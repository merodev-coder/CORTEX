import assert from 'node:assert/strict';
import { _electron } from 'playwright-core';
import { randomUUID } from 'node:crypto';

if (process.env.GITHUB_ACTIONS !== 'true') throw new Error('Run only on a disposable Windows runner');
const description = 'Runtime check ' + randomUUID();
for (const firstLaunch of [true, false]) {
  const app = await _electron.launch({ executablePath: process.argv[2], timeout: 30000 });
  try {
    const page = await app.firstWindow({ timeout: 20000 });
    page.on('pageerror', error => console.error(error.message));
    await page.waitForFunction(async () => window.cortex && (await window.cortex.backendHealth()).status === 'online',
      undefined, { timeout: 30000, polling: 500 });
    const sidebar = (name) => page.getByRole('button', {name, exact:true});
    if(firstLaunch) await sidebar('Collapse sidebar').click({timeout:10000});
    await sidebar('Expand sidebar').waitFor({timeout:10000});
    if(!firstLaunch) await sidebar('Expand sidebar').click({timeout:10000});
    await page.getByRole('button', { name: /Tasks$/ }).click({ timeout: 10000 });
    if (firstLaunch) await page.evaluate(text => window.cortex.createTask(text), description);
    const found = await page.evaluate(async text => (await window.cortex.listTasks()).tasks.some(t => t.description === text), description);
    assert.ok(found, 'Expected stored task');
    if (!firstLaunch) await page.getByText(description, { exact: true }).waitFor({ timeout: 25000 });
    console.log(firstLaunch ? 'Installed application and backend started' : 'Task visible after restart');
  } finally {
    await app.close();
  }
}
