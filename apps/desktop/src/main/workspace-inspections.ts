import { appendFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const execFileAsync = promisify(execFile);
const maxInspectionOutput = 10_000;

function boundOutput(output: string): string {
  if (output.length <= maxInspectionOutput) return output;
  return `${output.slice(0, maxInspectionOutput - 24)}\n[Output truncated.]`;
}

export const workspaceInspectionCommands = {
  git_status: {
    label: 'Git status',
    display: 'git --no-pager -c core.fsmonitor=false status --short --branch',
    args: ['--no-pager', '-c', 'core.fsmonitor=false', 'status', '--short', '--branch'],
  },
  git_diff_stat: {
    label: 'Git diff summary',
    display: 'git --no-pager -c core.fsmonitor=false diff --stat',
    args: ['--no-pager', '-c', 'core.fsmonitor=false', 'diff', '--stat'],
  },
  git_diff: {
    label: 'Working diff (tracked files)',
    display: 'git --no-pager -c core.fsmonitor=false diff --no-ext-diff --no-textconv --unified=3',
    args: ['--no-pager', '-c', 'core.fsmonitor=false', 'diff', '--no-ext-diff', '--no-textconv', '--unified=3'],
  },
  git_staged_diff: {
    label: 'Staged diff (tracked files)',
    display: 'git --no-pager -c core.fsmonitor=false diff --cached --no-ext-diff --no-textconv --unified=3',
    args: ['--no-pager', '-c', 'core.fsmonitor=false', 'diff', '--cached', '--no-ext-diff', '--no-textconv', '--unified=3'],
  },
  git_recent: {
    label: 'Recent commits',
    display: 'git --no-pager -c core.fsmonitor=false log -5 --oneline',
    args: ['--no-pager', '-c', 'core.fsmonitor=false', 'log', '-5', '--oneline'],
  },
} as const;

export type WorkspaceInspectionId = keyof typeof workspaceInspectionCommands;

export interface WorkspaceInspectionResult {
  command: WorkspaceInspectionId;
  label: string;
  display: string;
  success: boolean;
  exitCode: number | null;
  output: string;
}

export class WorkspaceInspectionService {
  constructor(private readonly auditPath: string) {}

  async run(workspaceId: string, root: string, command: WorkspaceInspectionId): Promise<WorkspaceInspectionResult> {
    const definition = workspaceInspectionCommands[command];
    await appendFile(this.auditPath, `${JSON.stringify({
      at: new Date().toISOString(), workspaceId, operation: 'approved_git_inspection', command,
    })}\n`, { mode: 0o600 });

    try {
      const { stdout, stderr } = await execFileAsync('git', definition.args, {
        cwd: root,
        shell: false,
        windowsHide: true,
        timeout: 12_000,
        maxBuffer: 48 * 1024,
        encoding: 'utf8',
        env: {
          ...process.env,
          GIT_OPTIONAL_LOCKS: '0',
          GIT_TERMINAL_PROMPT: '0',
          GIT_PAGER: 'cat',
          NO_COLOR: '1',
        },
      });
      return {
        command,
        label: definition.label,
        display: definition.display,
        success: true,
        exitCode: 0,
        output: boundOutput(`${stdout}${stderr}`),
      };
    } catch (error) {
      const failure = error as NodeJS.ErrnoException & { stdout?: string; stderr?: string; killed?: boolean; signal?: string };
      const exitCode = typeof failure.code === 'number' ? failure.code : null;
      const output = [failure.stdout, failure.stderr].filter((value): value is string => typeof value === 'string' && value.length > 0).join('\n');
      return {
        command,
        label: definition.label,
        display: definition.display,
        success: false,
        exitCode,
        output: boundOutput(failure.killed
          ? `Inspection timed out after 12 seconds.\n${output}`
          : output || (failure.code === 'ENOENT' ? 'Git is not available on this device.' : 'Git could not complete this inspection.')),
      };
    }
  }
}
