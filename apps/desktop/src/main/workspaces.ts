import { randomUUID } from 'node:crypto';
import { appendFile, lstat, mkdir, open, readFile, readdir, realpath, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, relative, resolve, sep } from 'node:path';

export interface WorkspaceGrant { id: string; name: string; root: string; quickCreate?: boolean; personal?: boolean }
export interface WorkspaceEntry { name: string; kind: 'file' | 'directory' | 'symlink' | 'other'; size: number }

const maxFileBytes = 2 * 1024 * 1024;
const maxSearchEntries = 5000;
const maxSearchResults = 100;

export class WorkspaceFileService {
  private grants = new Map<string, WorkspaceGrant>();
  // Only the last successful assistant edit is reversible, for this process.
  private previous?: {id:string; path:string; before:Buffer; after:Buffer};
  private editing=false;
  askedPersonal = false;

  async setPersonal(roots:string[]){
    const next=new Map([...this.grants].filter(([,g])=>!g.personal));
    for(const directory of roots){
      const root=await realpath(directory);
      this.check(root);
      if(!(await stat(root)).isDirectory() || [...next.values()].some(g=>g.root===root))continue;
      const id=randomUUID();
      next.set(id,{id,root,name:basename(root),personal:true,quickCreate:true});
    }
    const previous=this.grants,asked=this.askedPersonal;
    this.grants=next;
    this.previous=undefined;
    this.askedPersonal=true;
    try{await this.persist()}
    catch(error){this.grants=previous;this.askedPersonal=asked;throw error}
  }

  private excluded = new Set<string>();
  private writes = Promise.resolve();

  constructor(private readonly grantsFile: string, private readonly privateRoots: string[] = []) {}

  protections() { return [...this.excluded]; }

  async protect(paths: string[]) {
    const canonical = await Promise.all(paths.map(path => realpath(path)));
    for (const path of canonical) this.excluded.add(path);
    this.previous=undefined;
    await this.persist();
  }

  async restore(path: string) {
    if (!this.excluded.delete(path)) throw new Error('Unknown protected path');
    try { await this.persist(); }
    catch (error) { this.excluded.add(path); throw error; }
  }

  async setQuickCreate(id: string, enabled: boolean) {
    const grant = this.getGrant(id);
    grant.quickCreate = enabled;
    try { await this.persist(); }
    catch (error) { grant.quickCreate = false; throw error; }
  }

  private blocked(path: string, includeChildren = false) {
    if (path.toLowerCase().split(sep).some(part =>
      /^(?:\.pixel-keys|\.ssh|\.aws|\.gnupg|\.git|\.npmrc|\.netrc|\.git-credentials|\.env(?:\..*)?|id_rsa|id_ed25519|.+\.(?:pem|pfx|p12|key))$/.test(part))) return true;
    return [...this.privateRoots, ...this.excluded].some(root =>
      this.isContained(root, path) || (includeChildren && this.isContained(path, root)));
  }

  private check(path: string, includeChildren = false) {
    if (this.blocked(path, includeChildren)) throw new Error('Protected by Pixel file access settings');
  }

  async inspectionRoot(id: string) {
    const root = await this.resolveGrantedRoot(id);
    this.check(root, true);
    return root;
  }

  async initialize(): Promise<void> {
    let stored: string;
    try {
      stored = await readFile(this.grantsFile, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await mkdir(dirname(this.grantsFile), { recursive: true });
      await this.persist();
      return;
    }
    // Older installations stored just the grants array.
    const data = JSON.parse(stored);
    this.askedPersonal=data?.askedPersonal===true;
    const saved = Array.isArray(data) ? data : data?.grants;
    const exclusions = Array.isArray(data) ? [] : data?.protectedPaths;
    if (!Array.isArray(saved) || !Array.isArray(exclusions) ||
        exclusions.some(path => typeof path !== 'string' || !isAbsolute(path))) {
      throw new Error('Invalid workspace permissions');
    }
    this.excluded = new Set(exclusions);
    for (const item of saved) {
      if (!item || typeof item !== 'object') continue;
      const candidate = item as Partial<WorkspaceGrant>;
      if (typeof candidate.id !== 'string' || !/^[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(candidate.id) || typeof candidate.root !== 'string') continue;
      try {
        const root = await realpath(candidate.root);
        if (!this.blocked(root) && root === candidate.root && (await stat(root)).isDirectory()) this.grants.set(candidate.id, { id: candidate.id, root, name: basename(root) || root, quickCreate: candidate.quickCreate === true, ...(candidate.personal===true?{personal:true}:{}) });
      } catch { /* A moved or removed grant is ignored. */ }
    }
    await this.persist();
  }

  listWorkspaces(): WorkspaceGrant[] { return [...this.grants.values()]; }

  async resolveGrantedRoot(id: string): Promise<string> {
    const grant = this.getGrant(id);
    const root = await realpath(grant.root);
    if (root !== grant.root || !(await stat(root)).isDirectory()) {
      throw new Error('The granted workspace root is no longer available at its approved location');
    }
    this.check(root);
    return root;
  }

  async grantDirectory(directory: string): Promise<WorkspaceGrant> {
    const root = await realpath(directory);
    this.check(root);
    if (!(await stat(root)).isDirectory()) throw new Error('Selected workspace is not a directory');
    const existing = [...this.grants.values()].find((grant) => grant.root === root);
    if (existing) return existing;
    const grant = { id: randomUUID(), root, name: root.split(/[\\/]/).at(-1) ?? root };
    this.grants.set(grant.id, grant);
    await this.persist();
    return grant;
  }

  async revoke(id: string): Promise<void> {
    if(this.previous?.id===id)this.previous=undefined;
    if (!this.grants.delete(id)) throw new Error('Workspace grant was not found');
    await this.persist();
  }

  async list(id: string, requestedPath = ''): Promise<WorkspaceEntry[]> {
    const directory = await this.resolvePath(id, requestedPath);
    const details = await stat(directory);
    if (!details.isDirectory()) throw new Error('Selected path is not a directory');
    const entries = await readdir(directory, { withFileTypes: true });
    const output: WorkspaceEntry[] = [];
    for (const entry of entries) {
      const target = resolve(directory, entry.name);
      if (this.blocked(target)) continue;
      try {
        const info = await lstat(target);
        const kind = info.isSymbolicLink() ? 'symlink' : info.isDirectory() ? 'directory' : info.isFile() ? 'file' : 'other';
        output.push({ name: entry.name, kind, size: info.size });
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
    }
    return output.sort((a, b) => Number(b.kind === 'directory') - Number(a.kind === 'directory') || a.name.localeCompare(b.name));
  }

  async read(id: string, requestedPath: string): Promise<{ content: string; size: number }> {
    const path = await this.resolvePath(id, requestedPath);
    const info = await stat(path);
    if (!info.isFile()) throw new Error('Selected path is not a regular file');
    if (info.size > maxFileBytes) throw new Error('File is larger than the 2 MiB editor limit');
    const bytes = await readFile(path);
    if (bytes.includes(0)) throw new Error('Binary files cannot be opened in the text editor');
    try { return { content: new TextDecoder('utf-8', { fatal: true }).decode(bytes), size: bytes.byteLength }; }
    catch { throw new Error('Only valid UTF-8 text files can be opened in the editor'); }
  }

  async write(id: string, requestedPath: string, content: string): Promise<{ size: number }> {
    const bytes = Buffer.from(content, 'utf8');
    if (bytes.byteLength > maxFileBytes) throw new Error('File is larger than the 2 MiB editor limit');
    const path = await this.resolvePath(id, requestedPath, true);
    try {
      const existing = await stat(path);
      if (!existing.isFile()) throw new Error('Selected path is not a regular file');
      await writeFile(await realpath(path), bytes, { flag: 'w' });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      await writeFile(path, bytes, { flag: 'wx' });
    }
    return { size: bytes.byteLength };
  }

  async fileSnapshot(id:string,requestedPath:string){
    const path=await this.resolvePath(id,requestedPath);
    const info=await stat(path);
    if(!info.isFile()||info.size>maxFileBytes)throw new Error('Expected a small text file');
    const bytes=await readFile(path);
    if(bytes.length>maxFileBytes||bytes.includes(0))throw new Error('Expected a small text file');
    new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    return bytes;
  }

  async replaceChecked(id:string,path:string,before:Buffer,after:Buffer,undo=false){
    if(this.editing)throw new Error('Another edit is in progress');
    if(after.length>maxFileBytes||after.includes(0))throw new Error('Invalid file content');
    this.editing=true;
    try{
      const file=await this.resolvePath(id,path);
      const tmp=resolve(dirname(file),'.pixel-'+randomUUID()+'.tmp');
      // Keep the original intact until a complete replacement is on disk.
      const handle=await open(tmp,'wx',0o600);
      try{
        try{await handle.writeFile(after);await handle.sync()}
        finally{await handle.close()}
        if(!(await this.fileSnapshot(id,path)).equals(before))return false;
        if(await this.resolvePath(id,path)!==file)return false;
        this.check(file);
        await rename(tmp,file);
      }finally{await rm(tmp,{force:true}).catch(()=>undefined)}
      this.previous=undo?undefined:{id,path,before,after};
      return true;
    }finally{this.editing=false}
  }

  async undoLastEdit(confirm:(file:string)=>Promise<boolean>,active:()=>boolean){
    const edit=this.previous;
    if(!edit)return 'No file edit to undo in this session.';
    const grant=this.getGrant(edit.id);
    const file=await this.resolvePath(edit.id,edit.path);
    if(!(grant.personal&&grant.quickCreate)&&!await confirm(file))return 'Cancelled.';
    if(!active()||edit!==this.previous)return 'Cancelled.';
    const restored=await this.replaceChecked(edit.id,edit.path,edit.after,edit.before,true);
    return restored?'Restored '+file:'File changed since the edit. Nothing overwritten.';
  }

  async validateNewFile(id:string,requestedPath:string){
    const path=await this.resolvePath(id,requestedPath,true);
    try{await lstat(path)}
    catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return;throw error}
    throw new Error('File already exists');
  }

  async newTextFile(id: string, requestedPath: string): Promise<void> {
    const path = await this.resolvePath(id, requestedPath, true);
    await writeFile(path, '', { flag: 'wx', mode: 0o600 });
  }

  async createFile(id: string, requestedPath: string, content: string): Promise<{ size: number }> {
    if (content.includes('\0')) throw new Error('Agent file proposals must contain text only');
    const bytes = Buffer.from(content, 'utf8');
    if (bytes.byteLength > maxFileBytes) throw new Error('File is larger than the 2 MiB editor limit');
    const path = await this.resolvePath(id, requestedPath, true);
    const grant = this.getGrant(id);
    await appendFile(`${this.grantsFile}.audit.jsonl`, `${JSON.stringify({
      at: new Date().toISOString(), workspaceId: id, operation: 'create_file_approved',
      path: relative(grant.root, path).split(sep).join('/'),
    })}\n`, { mode: 0o600 });
    try {
      await writeFile(path, bytes, { flag: 'wx', mode: 0o600 });
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'EEXIST') {
        throw new Error('A file or folder already exists at that path. Choose a new path; nothing was overwritten.');
      }
      throw error;
    }
    return { size: bytes.byteLength };
  }

  async createFolder(id: string, requestedPath: string): Promise<void> {
    const path = await this.resolvePath(id, requestedPath, true);
    await mkdir(path);
  }

  async itemKind(id:string,requestedPath:string){
    const path=await this.resolvePath(id,requestedPath);
    const info=await stat(path);
    if(info.isDirectory())return 'folder';
    if(info.isFile())return 'file';
    throw new Error('Unsupported item');
  }

  async move(id: string, source: string, destination: string): Promise<void> {
    const from = await this.resolvePath(id, source);
    if (from === this.getGrant(id).root) throw new Error('The workspace root cannot be moved');
    const to = await this.resolvePath(id, destination, true);
    try { await stat(to); throw new Error('Destination already exists'); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
    this.check(from, true);
    this.check(to, true);
    await rename(from, to);
    const previous=this.previous;
    if(previous?.id===id){
      const old=resolve(this.getGrant(id).root,previous.path);
      if(this.isContained(from,old))previous.path=relative(this.getGrant(id).root,resolve(to,relative(from,old)));
    }
  }

  async delete(id: string, requestedPath: string): Promise<void> {
    const path = await this.resolvePath(id, requestedPath);
    const grant = this.getGrant(id);
    if (path === grant.root) throw new Error('The workspace root cannot be deleted');
    this.check(path, true);
    await rm(path, { recursive: true, force: false });
    await appendFile(`${this.grantsFile}.audit.jsonl`, `${JSON.stringify({ at: new Date().toISOString(), workspaceId: id, operation: 'delete', path: relative(grant.root, path).split(sep).join('/') })}\n`, { mode: 0o600 });
  }

  async search(id: string, query: string): Promise<Array<{ path: string; kind: 'file' | 'directory' }>> {
    const needle = query.trim().toLocaleLowerCase();
    if (!needle) return [];
    if (needle.length > 200) throw new Error('Search query is too long');
    const root = await this.resolveGrantedRoot(id);
    const pending = [root];
    const results: Array<{ path: string; kind: 'file' | 'directory' }> = [];
    let scanned = 0;
    while (pending.length && scanned < maxSearchEntries && results.length < maxSearchResults) {
      const directory = pending.pop();
      if (!directory) break;
      if (this.blocked(directory)) continue;
      let entries;
      try { entries = await readdir(directory, { withFileTypes: true }); } catch { continue; }
      for (const entry of entries) {
        if (++scanned > maxSearchEntries) break;
        if (entry.isSymbolicLink()) continue;
        const path = resolve(directory, entry.name);
        if (this.blocked(path)) continue;
        const relativePath = relative(root, path);
        const kind = entry.isDirectory() ? 'directory' : entry.isFile() ? 'file' : null;
        if (kind && entry.name.toLocaleLowerCase().includes(needle)) {
          results.push({ path: relativePath.split(sep).join('/'), kind });
          if (results.length >= maxSearchResults) break;
        }
        if (entry.isDirectory()) pending.push(path);
      }
    }
    return results;
  }

  private getGrant(id: string): WorkspaceGrant {
    const grant = this.grants.get(id);
    if (!grant) throw new Error('Workspace is not granted');
    return grant;
  }

  private async resolvePath(id: string, requestedPath: string, allowMissing = false): Promise<string> {
    const root = await this.resolveGrantedRoot(id);
    if (requestedPath.includes(':') || requestedPath.split(/[\\/]/).some(part =>
      part === '..' || (part !== '.' && /[. ]$/.test(part)))) throw new Error('Invalid workspace path');
    if (isAbsolute(requestedPath)) throw new Error('Absolute paths are not accepted');
    const candidate = resolve(root, requestedPath);
    this.check(candidate);
    if (!this.isContained(root, candidate)) throw new Error('Path is outside the granted workspace');
    await this.rejectSymlinkComponents(root, requestedPath, allowMissing);
    try {
      const canonical = await realpath(candidate);
      this.check(canonical);
      const info = await stat(canonical);
      if (info.isFile() && info.nlink > 1) throw new Error('Hard-linked files are unavailable');
      if (!this.isContained(root, canonical)) throw new Error('Path resolves outside the granted workspace');
      return canonical;
    } catch (error) {
      if (!allowMissing || (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      const parent = await realpath(dirname(candidate));
      if (!this.isContained(root, parent)) throw new Error('Path resolves outside the granted workspace');
      const target = resolve(parent, basename(candidate));
      this.check(target);
      return target;
    }
  }

  private async rejectSymlinkComponents(root: string, requestedPath: string, allowMissing: boolean): Promise<void> {
    let current = root;
    const parts = requestedPath.split(/[\\/]+/).filter((part) => part && part !== '.');
    for (const part of parts) {
      current = resolve(current, part);
      try {
        if ((await lstat(current)).isSymbolicLink()) throw new Error('Symbolic links are not allowed for workspace operations');
      } catch (error) {
        if (allowMissing && (error as NodeJS.ErrnoException).code === 'ENOENT') return;
        throw error;
      }
    }
  }

  private isContained(root: string, path: string): boolean {
    const within = relative(root, path);
    return within === '' || (within !== '..' && !within.startsWith(`..${sep}`) && !isAbsolute(within));
  }

  private persist(): Promise<void> {
    const next = this.writes.then(() => this.save());
    this.writes = next.catch(() => undefined);
    return next;
  }

  private async save(): Promise<void> {
    await mkdir(dirname(this.grantsFile), { recursive: true });
    const temporary = `${this.grantsFile}.${randomUUID()}.tmp`;
    await writeFile(temporary, JSON.stringify({grants:this.listWorkspaces(), protectedPaths:this.protections(),askedPersonal:this.askedPersonal}, null, 2), { mode: 0o600 });
    try { await rename(temporary, this.grantsFile); }
    catch (error) { await rm(temporary, { force: true }).catch(() => undefined); throw error; }
  }
}
