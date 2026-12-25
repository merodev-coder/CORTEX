import assert from 'node:assert/strict';
import { _electron } from 'playwright-core';
import { randomUUID } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';

if (process.env.GITHUB_ACTIONS !== 'true') throw new Error('Run only on a disposable Windows runner');
// A headless runner cannot answer a native first-launch prompt. Choose no access.
const profile = join(process.env.APPDATA, 'CORTEX');
mkdirSync(profile,{recursive:true});
writeFileSync(join(profile,'workspace-grants.json'),JSON.stringify({
  grants:[],protectedPaths:[],askedPersonal:true
}),{flag:'wx'});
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
    await companion.locator('.actor .animated-pixel').waitFor({timeout:10000});
    assert.match(await companion.locator('.animated-pixel').evaluate(el=>getComputedStyle(el).backgroundImage),/^url/);
    await companion.locator('.pet').click({timeout:10000});
    const request=companion.getByLabel('Request for Pixel');
    await request.waitFor({timeout:10000});
    assert.ok(!app.windows().some(w=>w.url().endsWith('#quick')));
    await request.fill('Test request');
    await companion.keyboard.press('Escape');
    await request.waitFor({state:'hidden',timeout:5000});
    await page.bringToFront();
    console.log('Character listened inline');
    const sidebar = (name) => page.getByRole('button', {name, exact:true});
    await sidebar('Settings').click({timeout:10000});
    await sidebar('Check for updates').waitFor({timeout:10000});
    await sidebar('Protect files').waitFor({timeout:10000});
    await sidebar('Protect folders').waitFor({timeout:10000});
    await page.getByLabel('API key',{exact:true}).waitFor({timeout:10000});
    assert.deepEqual(await page.evaluate(()=>window.cortex.accessSettings({type:'list'})),{grants:[],protectedPaths:[],developer:true});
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
