// Real Settings and grouping feedback with local synthetic tabs for the Chrome Web Store.
// Everything else in store/ is drawn by media/ (Remotion). Needs Playwright:
//   npm install && npx playwright install chromium && npm run screenshots
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const src = path.join(root, 'src');
const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'neat-tab-sorter-screenshots-'));
const context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1280, height: 800 },
    args: [`--disable-extensions-except=${src}`, `--load-extension=${src}`, '--host-resolver-rules=MAP *.test ~NOTFOUND'],
});
try {
    // Read the extension id right away: its service worker stops when idle.
    let [worker] = context.serviceWorkers();
    worker ??= await context.waitForEvent('serviceworker');
    const extensionId = new URL(worker.url()).host;
    const page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/options.html`);
    await page.getByRole('checkbox', { name: 'Allow local sorting' }).check();
    await page.locator('#sortBy-hint').waitFor();
    await page.selectOption('#sortBy', 'custom');
    await page.locator('#activity-result').filter({ hasText: 'Saved' }).waitFor();
    await page.getByRole('checkbox', { name: 'Group tabs by activity' }).check();
    await page.getByRole('button', { name: 'Sort and group this window', disabled: false }).waitFor();
    for (const [colorScheme, file] of [['light', 'screenshot-4-settings.png'], ['dark', 'screenshot-5-settings-dark.png']]) {
        await page.emulateMedia({ colorScheme });
        await page.goto(`chrome-extension://${extensionId}/options.html`);
        await page.locator('[name="groupByActivity"]:checked').waitFor();
        if (colorScheme === 'dark') {
            await page.locator('summary').filter({ hasText: 'Categories' }).click();
        } else {
            await page.addStyleTag({ content: 'body { zoom: 1.1 }' });
        }
        await page.screenshot({ path: path.join(root, 'store', file) });
        console.log(`Rendered store/${file}`);
    }
    await page.locator('#categories > summary').click();
    const titles = ['Flights to Oslo', 'Weather forecast', 'Hotels in Oslo', 'Weather forecast for Oslo', 'Reading list'];
    await context.route('https://*.test/**', route => {
        const id = Number(new URL(route.request().url()).pathname.slice(1));
        return route.fulfill({ contentType: 'text/html', body: `<!doctype html><title>${titles[id]}</title>` });
    });
    for (const [index, host] of ['airline', 'weather', 'rooms', 'forecast', 'books'].entries()) {
        const tab = await context.newPage();
        await tab.goto(`https://${host}.test/${index}`);
    }
    await page.bringToFront();
    await page.getByRole('button', { name: 'Sort and group this window' }).click();
    await page.locator('#activity-result').filter({ hasText: /Travel, Weather: grouped 4 tabs.*1 tab left ungrouped/ }).waitFor();
    await page.screenshot({ path: path.join(root, 'store/screenshot-5-result.png') });
    console.log('Rendered store/screenshot-5-result.png');
} finally {
    await context.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
}
