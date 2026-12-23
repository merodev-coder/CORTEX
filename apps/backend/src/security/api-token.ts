import { randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

const tokenPattern = /^[A-Za-z0-9_-]{43}$/;

export async function loadOrCreateApiToken(tokenPath: string): Promise<string> {
  await mkdir(dirname(tokenPath), { recursive: true });
  try {
    return validate(await readFile(tokenPath, 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }

  const token = randomBytes(32).toString('base64url');
  try {
    await writeFile(tokenPath, token, { encoding: 'utf8', flag: 'wx', mode: 0o600 });
    return token;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
    return validate(await readFile(tokenPath, 'utf8'));
  }
}

function validate(value: string): string {
  const token = value.trim();
  if (!tokenPattern.test(token)) throw new Error('CORTEX API token file is malformed');
  return token;
}
