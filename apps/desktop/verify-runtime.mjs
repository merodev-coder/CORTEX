import assert from 'node:assert/strict';
import { _electron } from 'playwright-core';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { dirname } from 'node:path';

if (process.env.GITHUB_ACTIONS !== 'true') throw new Error('Run only on a disposable Windows runner');
const description = 'Runtime check ' + randomUUID();
for (const firstLaunch of [true, false]) {
  if (!firstLaunch) {
    execFileSync(process.argv[3],['/VERYSILENT','/NORESTART','/NOCLOSEAPPLICATIONS','/DIR='+dirname(process.argv[2])],
      {windowsHide:true,timeout:120000});
    console.log('In-place installation succeeded');
  }
  const app = await _electron.launch({ executablePath: process.argv[2], timeout: 30000 });
  try {
    async function findWindow(predicate){
      for(let tries=0;tries<150;tries++){
        const win=app.windows().find(predicate);
        if(win)return win;
        await new Promise(resolve=>setTimeout(resolve,200));
      }
      throw Error('Missing window: '+predicate);
    }
    const main = (p) => !p.url().includes('#') && p.url().includes('index.html');
    const page = await findWindow(main);
    page.on('pageerror', error => console.error(error.message));
    await page.waitForFunction(async () => window.cortex && (await window.cortex.backendHealth()).status === 'online',
      undefined, { timeout: 30000, polling: 500 });
    const pet = (p)=>p.url().endsWith('#friend');
    const companion = await findWindow(pet);
    await companion.locator('.pet .animated-pixel').waitFor({timeout:10000});
    assert.match(await companion.locator('.animated-pixel').evaluate(el=>getComputedStyle(el).backgroundImage),/^url/);
    await companion.locator('.pet').click({timeout:10000});
    const overlay = (p)=>p.url().endsWith('#quick');
    const panel = await findWindow(overlay);
    await panel.locator('.quick canvas.strings').waitFor({timeout:10000});
    const closed=panel.waitForEvent('close',{timeout:5000});
    await panel.keyboard.press('Escape').catch(error=>{if(!panel.isClosed())throw error});
    await closed;
    await page.bringToFront();
    console.log('Character opened voice panel');
    const sidebar = (name) => page.getByRole('button', {name, exact:true});
    await sidebar('Settings').click({timeout:10000});
    await sidebar('Check for updates').waitFor({timeout:10000});
    await sidebar('Protect files').waitFor({timeout:10000});
    await sidebar('Protect folders').waitFor({timeout:10000});
    await page.getByLabel('API key',{exact:true}).waitFor({timeout:10000});
    assert.deepEqual(await page.evaluate(()=>window.cortex.accessSettings({type:'list'})),{grants:[],protectedPaths:[]});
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
