// Runs the extension in a real (headless) Chromium. Needs Playwright:
//   npm install && npx playwright install chromium && npm run test:e2e
// Set EXTENSION_DIR to test another build, e.g. the unzipped Chrome Web Store package.
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const extensionDir = path.resolve(process.env.EXTENSION_DIR ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src'));
let server;
let context;
let worker;
let page;
let extensionId;
const errors = [];

// Pages at http://<name>.localhost:<port>/<path>?t=<title>; Chrome resolves *.localhost locally.
const url = (host, pathname = '/', title) => `http://${host}.localhost:${server.address().port}${pathname}${title ? `?t=${encodeURIComponent(title)}` : ''}`;

/** Runs `fn(arg)` in the extension's options page, where the real engine is loaded as `engine`. */
async function inExtension(fn, arg) {
    await page.evaluate(async () => {
        if (globalThis.engine) return;
        globalThis.engine = await import(chrome.runtime.getURL('engine.js'));
        globalThis.feedback = await import(chrome.runtime.getURL('feedback.js'));
        globalThis.loaded = async windowId => {
            for (let i = 0; i < 400; i++) {
                const tabs = await chrome.tabs.query({ windowId });
                if (tabs.every(tab => tab.status === 'complete')) return tabs;
                await new Promise(resolve => setTimeout(resolve, 50));
            }
            throw new Error('Tabs did not finish loading');
        };
        globalThis.snapshot = async windowId => (await chrome.tabs.query({ windowId }))
            .sort((a, b) => a.index - b.index)
            .map(({ id, url, title, pinned, groupId, splitViewId }) => ({ id, url, title, pinned, groupId, splitViewId }));
    });
    return page.evaluate(fn, arg);
}

/**
 * Waits until `fn` returns true in the extension page. (page.waitForFunction can't be used there:
 * it polls by evaluating strings, which the extension's content security policy blocks.)
 */
async function inExtensionUntil(fn, timeout = 5000) {
    const deadline = Date.now() + timeout;
    while (!(await page.evaluate(fn))) {
        assert.ok(Date.now() < deadline, `Timed out waiting for ${fn}`);
        await new Promise(resolve => setTimeout(resolve, 50));
    }
}

const titles = tabs => tabs.map(tab => tab.title);
const membership = tabs => Object.fromEntries(tabs.map(tab => [tab.id, tab.groupId]));

before(async () => {
    server = http.createServer((request, response) => {
        const title = new URL(request.url, 'http://localhost').searchParams.get('t') ?? request.url;
        response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
        response.end(`<!doctype html><title>${title.replace(/</g, '&lt;')}</title>`);
    });
    await new Promise(resolve => server.listen(0, resolve));

    // An empty path lets Playwright create the profile and remove it on close.
    context = await chromium.launchPersistentContext('', {
        channel: 'chromium',
        headless: true,
        // Fail locally if the Social fixture ever misses a request.
        args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`,
            '--host-resolver-rules=MAP x.com ~NOTFOUND'],
    });
    context.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    context.on('weberror', error => errors.push(String(error.error())));
    [worker] = context.serviceWorkers();
    worker ??= await context.waitForEvent('serviceworker');
    extensionId = new URL(worker.url()).host;
    page = await context.newPage();
    await page.goto(`chrome-extension://${extensionId}/options.html`);
});

after(async () => {
    await context?.close();
    server?.close();
});

test('the service worker registers its listeners', async () => {
    const listeners = await worker.evaluate(() => ({
        action: chrome.action.onClicked.hasListeners(),
        commands: chrome.commands.onCommand.hasListeners(),
        menus: chrome.contextMenus.onClicked.hasListeners(),
        installed: chrome.runtime.onInstalled.hasListeners(),
    }));
    assert.deepEqual(listeners, { action: true, commands: true, menus: true, installed: true });
});

test('installing opens the user guide', async () => {
    // The extension opens it asynchronously, so give it a moment.
    const deadline = Date.now() + 5000;
    while (!context.pages().some(p => p.url().endsWith('/userguide.html'))) {
        assert.ok(Date.now() < deadline, 'the user guide never opened');
        await new Promise(resolve => setTimeout(resolve, 50));
    }
});

test('the install guide requires a local choice; synced Date opened cannot start observation', async () => {
    const guide = context.pages().find(p => p.url().endsWith('/userguide.html'));
    const allow = guide.getByRole('checkbox', { name: 'Allow local sorting', disabled: false });
    await allow.waitFor();
    assert.equal(await allow.isChecked(), false);
    assert.equal(await page.locator('#settings').isVisible(), false);
    await inExtension(() => chrome.storage.sync.set({ sortBy: 'openedAt' }));
    const tab = await context.newPage();
    try {
        await tab.goto(url('a', '/', 'Before permission'));
        await allow.press('Space');
        await page.locator('#sortBy').waitFor();
        assert.equal(await page.locator('#sortBy').inputValue(), 'url');
        assert.match(await page.locator('#sortBy-hint').innerText(), /opening times are off/);
        assert.equal(await page.locator('option[value="openedAt"]').isDisabled(), true);
        const state = await inExtension(async () => ({
            stored: await chrome.storage.session.get(null),
            synced: await chrome.storage.sync.get(null),
        }));
        assert.deepEqual(state.stored, {});
        assert.deepEqual(state.synced, { sortBy: 'openedAt' });
    } finally {
        await tab.close();
        await inExtension(() => chrome.storage.sync.clear());
    }
});

test('the sort shortcut is assigned', async () => {
    const commands = await inExtension(() => chrome.commands.getAll());
    assert.ok(commands.find(command => command.name === '_execute_action').shortcut);
});

let windowId;
let before0;

test('URL sort: pinned first, groups by name, then ungrouped tabs', async () => {
    const urls = [
        url('b', '/2', 'Bravo 2'), url('a', '/10', 'Alpha 10'), url('z', '/', 'Zulu'), url('c', '/', '(5) Charlie'),
        url('a', '/2', 'Alpha 2'), url('www.d', '/', 'Delta'), url('e', '/x', 'Echo'), url('f', '/y', 'Foxtrot'),
        url('g', '/', 'Golf'), url('h', '/', 'Hotel'),
    ];
    ({ windowId, before: before0 } = await inExtension(async urls => {
        await chrome.storage.sync.clear();
        const win = await chrome.windows.create({ url: urls, focused: false });
        const tabs = await loaded(win.id);
        const id = u => tabs.find(tab => tab.url === u).id;
        await chrome.tabs.update(id(urls[2]), { pinned: true });
        const later = await chrome.tabs.group({ tabIds: [id(urls[7]), id(urls[6])], createProperties: { windowId: win.id } });
        await chrome.tabGroups.update(later, { title: '10. Later' });
        const work = await chrome.tabs.group({ tabIds: [id(urls[9]), id(urls[8])], createProperties: { windowId: win.id } });
        await chrome.tabGroups.update(work, { title: '2. Work' });
        await chrome.tabGroups.move(work, { index: -1 }); // after the ungrouped tabs, so sorting must move it
        return { windowId: win.id, before: await snapshot(win.id) };
    }, urls));
    const sorted = await inExtension(async id => { await engine.sortWindow(id); return snapshot(id); }, windowId);
    assert.deepEqual(titles(sorted), ['Zulu', 'Golf', 'Hotel', 'Echo', 'Foxtrot', 'Alpha 2', 'Alpha 10', 'Bravo 2', '(5) Charlie', 'Delta']);
    assert.deepEqual(membership(sorted), membership(before0));
});

test('re-sorting a sorted window moves nothing', async () => {
    const result = await inExtension(id => engine.sortWindow(id), windowId);
    assert.equal(result.moved, 0);
    assert.equal(result.total, 10);
});

test('undo restores the previous order exactly', async () => {
    const restored = await inExtension(async id => { await engine.undoSort(id); return snapshot(id); }, windowId);
    assert.deepEqual(restored.map(tab => tab.id), before0.map(tab => tab.id));
    assert.deepEqual(membership(restored), membership(before0));
    assert.equal(await inExtension(id => engine.undoSort(id), windowId), null, 'nothing left to undo');
});

test('title sort ignores unread counters, and group order can be kept', async () => {
    const sorted = await inExtension(async id => {
        await chrome.storage.sync.set({ sortBy: 'title', sortGroupsByTitle: false });
        await engine.sortWindow(id);
        return snapshot(id);
    }, windowId);
    // "10. Later" was left of "2. Work" before sorting, and stays there.
    assert.deepEqual(titles(sorted), ['Zulu', 'Echo', 'Foxtrot', 'Golf', 'Hotel', 'Alpha 2', 'Alpha 10', 'Bravo 2', '(5) Charlie', 'Delta']);
    await inExtension(() => chrome.storage.sync.clear());
});

test('150 shuffled tabs: correct, group-safe, fast and undoable', async t => {
    const hosts = ['alpha', 'beta', 'gamma', 'delta', 'epsilon', 'zeta', 'eta', 'theta', 'iota', 'kappa', 'www.lambda', 'mu'];
    const urls = Array.from({ length: 150 }, (_, i) => url(hosts[(i * 7) % hosts.length], `/page/${(i * 37) % 101}`, `Tab ${(i * 53) % 150}`));
    const report = await inExtension(async urls => {
        const win = await chrome.windows.create({ url: urls[0], focused: false });
        for (const u of urls.slice(1)) chrome.tabs.create({ windowId: win.id, url: u, active: false });
        let tabs = [];
        while (tabs.length < urls.length || tabs.some(tab => tab.status !== 'complete')) {
            await new Promise(resolve => setTimeout(resolve, 50));
            tabs = await chrome.tabs.query({ windowId: win.id });
        }
        tabs.sort((a, b) => a.index - b.index);
        for (const i of [3, 77, 120]) await chrome.tabs.update(tabs[i].id, { pinned: true });
        const groupTitles = ['3. C', '1. A', '', '20. T'];
        for (let g = 0; g < groupTitles.length; g++) {
            const groupId = await chrome.tabs.group({ tabIds: [10, 31, 52, 73, 94].map(i => tabs[i + g].id), createProperties: { windowId: win.id } });
            await chrome.tabGroups.update(groupId, { title: groupTitles[g] });
        }
        const before = await snapshot(win.id);
        let start = performance.now();
        await engine.sortWindow(win.id);
        const sortMs = performance.now() - start;
        const sorted = await snapshot(win.id);
        const movedAgain = (await engine.sortWindow(win.id)).moved;
        start = performance.now();
        await engine.undoSort(win.id);
        const undoMs = performance.now() - start;
        const restored = await snapshot(win.id);
        const groups = await chrome.tabGroups.query({ windowId: win.id });
        await chrome.windows.remove(win.id);
        return { before, sorted, restored, groups, sortMs, undoMs, movedAgain };
    }, urls);
    const { before, sorted, restored, groups } = report;
    assert.deepEqual(membership(sorted), membership(before), 'group membership unchanged');
    assert.equal(report.movedAgain, 0, 'second sort moves nothing');
    assert.deepEqual(restored.map(tab => tab.id), before.map(tab => tab.id), 'undo restores the order');

    // Check the result independently: pinned tabs, then groups by name, then ungrouped; each part by URL.
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    const key = u => { const parsed = new URL(u); return parsed.host.replace(/^www\./, '') + parsed.pathname; };
    const segments = [];
    for (const tab of sorted) {
        const name = tab.pinned ? 'pinned' : tab.groupId === -1 ? 'ungrouped' : groups.find(g => g.id === tab.groupId).title;
        if (segments.at(-1)?.name !== name) segments.push({ name, tabs: [] });
        segments.at(-1).tabs.push(tab);
    }
    assert.deepEqual(segments.map(s => s.name), ['pinned', '1. A', '3. C', '20. T', '', 'ungrouped']);
    for (const segment of segments.slice(1)) {
        for (let i = 1; i < segment.tabs.length; i++) {
            assert.ok(collator.compare(key(segment.tabs[i - 1].url), key(segment.tabs[i].url)) <= 0, `${segment.name} is sorted`);
        }
    }
    assert.ok(report.sortMs < 2000 && report.undoMs < 2000, `sort ${report.sortMs} ms, undo ${report.undoMs} ms`);
    t.diagnostic(`150 tabs: sort ${report.sortMs.toFixed(0)} ms, undo ${report.undoMs.toFixed(0)} ms`);
});

test('opening or closing tabs mid-sort never puts another tab in the wrong group', async t => {
    const rounds = await inExtension(async () => {
        const rounds = [];
        for (let round = 0; round < 12; round++) {
            const win = await chrome.windows.create({ url: 'about:blank#0', focused: false });
            await Promise.all(Array.from({ length: 39 }, (_, i) =>
                chrome.tabs.create({ windowId: win.id, url: `about:blank#${((i + 1) * 17 + round * 7) % 101}`, active: false })));
            const ids = (await snapshot(win.id)).map(tab => tab.id);
            for (let g = 0; g < 5; g++) {
                const groupId = await chrome.tabs.group({ tabIds: ids.slice(4 + g * 7, 7 + g * 7), createProperties: { windowId: win.id } });
                await chrome.tabGroups.update(groupId, { title: String((g * 3) % 5) });
            }
            const before = await snapshot(win.id);
            let done = false;
            const sorting = engine.sortWindow(win.id).finally(() => { done = true; });
            await new Promise(resolve => setTimeout(resolve, 1 + (round >> 1) * 2));
            const midSort = !done;
            const now = await snapshot(win.id);
            if (round % 2) {
                await chrome.tabs.remove(now[(round * 5) % now.length].id);
            } else {
                const index = now.findLastIndex(tab => tab.groupId !== -1); // open a tab next to a grouped one
                await chrome.tabs.create({ windowId: win.id, index: index + 1, openerTabId: now[index].id, url: 'about:blank#5', active: false });
            }
            await sorting;
            rounds.push({ midSort, before, after: await snapshot(win.id) });
            await chrome.windows.remove(win.id);
        }
        return rounds;
    });
    for (const { before, after } of rounds) {
        const groupOf = membership(before);
        for (const tab of after) if (tab.id in groupOf) assert.equal(tab.groupId, groupOf[tab.id], `${tab.url} changed group`);
    }
    t.diagnostic(`${rounds.filter(round => round.midSort).length} of ${rounds.length} rounds were interrupted mid-sort`);
});

test('the toolbar icon shows what a sort did, then clears', async () => {
    const shown = await inExtension(async id => {
        const [active] = await chrome.tabs.query({ active: true, windowId: id });
        const icon = async () => ({
            text: await chrome.action.getBadgeText({ tabId: active.id }),
            title: await chrome.action.getTitle({ tabId: active.id }),
        });
        await chrome.storage.sync.set({ sortBy: 'url' });
        const moved = await engine.sortWindow(id); // the previous test left this window sorted by title
        await feedback.showSorted(id, moved);
        const afterSort = { ...(await icon()), moved: moved.moved };
        await feedback.showSorted(id, await engine.sortWindow(id));
        const afterResort = await icon();
        await new Promise(resolve => setTimeout(resolve, 4300));
        return { afterSort, afterResort, cleared: await icon() };
    }, windowId);
    assert.ok(shown.afterSort.moved > 0);
    assert.equal(shown.afterSort.text, String(shown.afterSort.moved));
    assert.match(shown.afterSort.title, /^Sorted: moved \d+ of 10 tabs in \d+ ms\. Right-click to undo\.$/);
    assert.equal(shown.afterResort.text, '✓');
    assert.equal(shown.afterResort.title, 'Already sorted: none of the 10 tabs needed to move.');
    assert.equal(shown.cleared.text, '');
    assert.equal(shown.cleared.title, 'Sort tabs (right-click for undo and sort options)');
    await inExtension(() => chrome.storage.sync.clear());
});

test('recently used puts the last activated tab first and Undo restores the strip', async () => {
    const report = await inExtension(async urls => {
        const win = await chrome.windows.create({ url: urls[0], focused: false });
        try {
            const [first] = await loaded(win.id);
            const next = await chrome.tabs.create({ windowId: win.id, url: urls[1], active: true });
            await loaded(win.id);
            await chrome.storage.sync.set({ sortBy: 'lastAccessed' });
            await engine.sortWindow(win.id);
            const sorted = await snapshot(win.id);
            await engine.undoSort(win.id);
            return { first: first.id, next: next.id, sorted, restored: await snapshot(win.id) };
        } finally {
            await chrome.windows.remove(win.id);
            await chrome.storage.sync.clear();
        }
    }, [url('a'), url('z')]);
    assert.deepEqual(report.sorted.map(tab => tab.id), [report.next, report.first]);
    assert.deepEqual(report.restored.map(tab => tab.id), [report.first, report.next]);
});

test('Date opened: choose by keyboard, revisit the older tab, sort newest first and undo', async () => {
    const remember = page.getByRole('checkbox', { name: 'Remember opening times' });
    assert.equal(await remember.isChecked(), false);
    await remember.press('Space');
    await page.locator('#activity-result').filter({ hasText: /Date opened is available/ }).waitFor();
    const order = page.getByRole('combobox', { name: 'Sort tabs by' });
    await order.press('d');
    await inExtensionUntil(async () => (await chrome.storage.sync.get('sortBy')).sortBy === 'openedAt');
    await page.reload();
    await inExtensionUntil(() => document.getElementById('sortBy').value === 'openedAt');
    assert.match(await page.locator('#sortBy-hint').innerText(), /newest/i);
    const result = await inExtension(async urls => {
        const win = await chrome.windows.create({ url: urls[0], focused: false });
        try {
            const [older] = await loaded(win.id);
            const newer = await chrome.tabs.create({ windowId: win.id, url: urls[1], active: true });
            await loaded(win.id);
            await chrome.tabs.update(older.id, { active: true });
            await engine.sortWindow(win.id);
            const sorted = await snapshot(win.id);
            await engine.undoSort(win.id);
            const restored = await snapshot(win.id);
            return { older: older.id, newer: newer.id, sorted: sorted.map(t => t.id), restored: restored.map(t => t.id) };
        } finally {
            await chrome.windows.remove(win.id);
            await chrome.storage.sync.clear();
        }
    }, [url('a', '/', 'Older'), url('z', '/', 'Newer')]);
    assert.deepEqual(result.sorted, [result.newer, result.older]);
    assert.deepEqual(result.restored, [result.older, result.newer]);

    const fresh = await inExtension(async url => (await chrome.tabs.create({ url, active: false })).id, url('a', '/fresh'));
    try {
        await inExtensionUntil(async () => Object.keys(await chrome.storage.session.get(null)).some(key => key.startsWith('opened:')));
        await remember.uncheck();
        await page.locator('#activity-result').filter({ hasText: /Opening times cleared/ }).waitFor();
        assert.equal(await page.locator('option[value="openedAt"]').isDisabled(), true);
        const state = await inExtension(async () => ({
            session: await chrome.storage.session.get(null),
            sync: await chrome.storage.sync.get(null),
        }));
        assert.ok(!Object.keys(state.session).some(key => key.startsWith('opened:')));
        assert.deepEqual(state.sync, {});
    } finally {
        await inExtension(id => chrome.tabs.remove(id), fresh);
    }
});

test('activity groups: opt in by keyboard, keep manual groups and splits, undo even after a repeat click', async () => {
    const option = page.getByRole('checkbox', { name: 'Group tabs by activity' });
    assert.equal(await option.isChecked(), false);
    await option.press('Space');
    await inExtensionUntil(async () => (await chrome.storage.sync.get('groupByActivity')).groupByActivity);
    await page.reload();
    await page.locator('[name="groupByActivity"]:checked').waitFor();

    const report = await inExtension(async urls => {
        const win = await chrome.windows.create({ url: urls, focused: false });
        try {
            const original = await loaded(win.id);
            await chrome.tabs.update(original[0].id, { pinned: true });
            const manual = await chrome.tabs.group({ tabIds: original[1].id, createProperties: { windowId: win.id } });
            await chrome.tabGroups.update(manual, { title: 'Travel', color: 'red', collapsed: true });
            const split = await chrome.tabs.createSplit([original[7].id, original[8].id]);
            const before = await snapshot(win.id);
            const first = await engine.sortWindow(win.id);
            const sorted = await snapshot(win.id);
            const groups = await chrome.tabGroups.query({ windowId: win.id });
            const again = await engine.sortWindow(win.id);
            await chrome.storage.sync.set({ groupByActivity: false });
            const undone = await engine.undoSort(win.id);
            return { before, sorted, first, again, undone, groups, manual, split, restored: await snapshot(win.id) };
        } finally {
            await chrome.windows.remove(win.id);
            await chrome.storage.sync.clear();
        }
    }, [
        url('a', '/', 'Flights to Madrid'), url('b', '/', 'Madrid hotels'),
        url('z', '/', 'Flights to Kyoto'), url('c', '/', 'Pull requests'), url('d', '/', 'Inbox'),
        url('e', '/', 'Hotels in Kyoto'), url('f', '/', 'API reference'),
        url('g', '/', 'Monitor buying guide'), url('h', '/', 'Best monitors'),
    ]);
    const { groups, manual, sorted } = report;
    const members = id => titles(sorted.filter(tab => tab.groupId === id));
    assert.equal(report.first.regrouped, 4);
    assert.deepEqual(members(manual), ['Madrid hotels']);
    const handmade = groups.find(group => group.id === manual);
    assert.equal(handmade.collapsed, true);
    assert.equal(handmade.color, 'red');
    assert.deepEqual(members(groups.find(g => g.title === 'Travel' && g.id !== manual).id), ['Hotels in Kyoto', 'Flights to Kyoto']);
    assert.deepEqual(members(groups.find(g => g.title === 'Development').id), ['Pull requests', 'API reference']);
    assert.deepEqual(members(-1), ['Flights to Madrid', 'Inbox', 'Monitor buying guide', 'Best monitors']);
    assert.deepEqual(titles(sorted.filter(tab => tab.splitViewId === report.split)), ['Monitor buying guide', 'Best monitors']);
    assert.equal(report.again.regrouped, 0);
    assert.equal(report.again.moved, 0);
    assert.equal(report.undone.regrouped, 4);
    assert.deepEqual(report.restored, report.before);
});

test('two projects on the same sites stay separate and private through a repeat sort and Undo', async () => {
    const kestrel = ['Cobalt Kestrel — API docs', 'Issue #17 — Cobalt Kestrel', 'Cobalt Kestrel field research'];
    const beacon = ['Juniper Beacon — API docs', 'Issue #23 — Juniper Beacon', 'Juniper Beacon field research'];
    const bridge = 'Cobalt Kestrel vs Juniper Beacon';
    const note = 'Cobalt Kestrel — private notes';
    const report = await inExtension(async urls => {
        const win = await chrome.windows.create({ url: urls, focused: false });
        try {
            await chrome.storage.sync.set({ groupByActivity: true });
            const [first] = await loaded(win.id);
            const manual = await chrome.tabs.group({ tabIds: first.id, createProperties: { windowId: win.id } });
            await chrome.tabGroups.update(manual, { title: 'Topic 1', color: 'red' });
            const before = await snapshot(win.id);
            await engine.sortWindow(win.id);
            const sorted = await snapshot(win.id);
            const groups = await chrome.tabGroups.query({ windowId: win.id });
            const stored = await Promise.all([
                chrome.storage.session.get(null), chrome.storage.local.get(null), chrome.storage.sync.get(null),
            ]);
            const again = await engine.sortWindow(win.id);
            const repeated = await snapshot(win.id);
            await engine.undoSort(win.id);
            return { before, manual, sorted, groups, stored, again, repeated, restored: await snapshot(win.id) };
        } finally {
            await chrome.windows.remove(win.id);
            await chrome.storage.sync.clear();
        }
    }, [
        url('notes', '/', note), url('issues', '/', beacon[1]), url('docs', '/', kestrel[0]),
        url('research', '/', beacon[2]), url('compare', '/', bridge), url('issues', '/', kestrel[1]),
        url('research', '/', kestrel[2]), url('docs', '/', beacon[0]),
    ]);
    const { sorted, groups, manual } = report;
    const members = id => titles(sorted.filter(tab => tab.groupId === id));
    const handmade = groups.find(group => group.id === manual);
    assert.equal(handmade.title, 'Topic 1');
    assert.equal(handmade.color, 'red');
    assert.deepEqual(members(manual), [note]);
    assert.deepEqual(members(-1), [bridge]);
    for (const project of [kestrel, beacon]) {
        const docs = sorted.find(tab => tab.title === project[0]);
        assert.deepEqual(members(docs.groupId), project);
    }
    const topics = groups.filter(group => group.id !== manual);
    assert.equal(topics.length, 2);
    for (const topic of topics) assert.match(topic.title, /^Topic [1-9]\d*$/);
    assert.notEqual(topics[0].title, topics[1].title);
    assert.notEqual(topics[0].color, topics[1].color);
    assert.doesNotMatch(JSON.stringify(report.stored), /cobalt|kestrel|juniper|beacon/i);
    assert.equal(report.again.regrouped, 0);
    assert.equal(report.again.moved, 0);
    assert.deepEqual(report.repeated, sorted);
    assert.deepEqual(report.restored, report.before);
});

test('one later match joins the right project, not a handmade copy, and Undo spares earlier members', async () => {
    const report = await inExtension(async urls => {
        const win = await chrome.windows.create({ url: urls.slice(0, -1), focused: false });
        try {
            await chrome.storage.sync.set({ groupByActivity: true });
            const [note, other, target] = await loaded(win.id);
            const manual = await chrome.tabs.group({ tabIds: note.id, createProperties: { windowId: win.id } });
            await engine.sortWindow(win.id);
            const { groupId } = await chrome.tabs.get(target.id);
            const { title, color } = await chrome.tabGroups.get(groupId);
            await chrome.tabGroups.update(manual, { title, color });

            const later = await chrome.tabs.create({ windowId: win.id, url: urls.at(-1), active: false });
            await loaded(win.id);
            const before = await snapshot(win.id);
            await engine.sortWindow(win.id);
            const joined = await snapshot(win.id);
            await engine.undoSort(win.id);
            return { before, joined, manual, other: other.id, groupId, later: later.id, restored: await snapshot(win.id) };
        } finally {
            await chrome.windows.remove(win.id);
            await chrome.storage.sync.clear();
        }
    }, [
        url('notes', '/', 'Juniper Beacon — my notes'),
        url('docs', '/', 'Cobalt Kestrel docs'), url('docs', '/', 'Juniper Beacon docs'),
        url('issues', '/', 'Issue #17 — Cobalt Kestrel'), url('issues', '/', 'Issue #23 — Juniper Beacon'),
        url('research', '/', 'Juniper Beacon field research'),
    ]);
    const original = membership(report.before);
    assert.notEqual(report.groupId, report.manual);
    assert.notEqual(original[report.other], -1);
    assert.notEqual(original[report.other], report.groupId);
    assert.equal(original[report.later], -1);
    assert.deepEqual(membership(report.joined), { ...original, [report.later]: report.groupId });
    assert.deepEqual(report.restored, report.before);
});

test('a later match joins only a Neat group; undo spares earlier members and manual additions', async () => {
    const report = await inExtension(async urls => {
        const win = await chrome.windows.create({ url: urls.slice(0, 2), focused: false });
        try {
            const [first] = await loaded(win.id);
            await chrome.storage.sync.set({ groupByActivity: true });
            const sorted = await engine.sortWindow(win.id);
            await feedback.showSorted(win.id, sorted);
            const title = await chrome.action.getTitle({ tabId: first.id });
            const { groupId } = await chrome.tabs.get(first.id);
            const later = await chrome.tabs.create({ windowId: win.id, url: urls[2], active: false });
            await loaded(win.id);
            await engine.sortWindow(win.id);
            const joined = (await chrome.tabs.get(later.id)).groupId;
            const extra = await chrome.tabs.create({ windowId: win.id, url: urls[3], active: false });
            await chrome.tabs.group({ groupId, tabIds: extra.id });
            await loaded(win.id);
            const undo = await engine.undoSort(win.id);
            await feedback.showUndone(win.id, undo);
            const undoTitle = await chrome.action.getTitle({ tabId: first.id });
            const restored = await snapshot(win.id);
            await chrome.tabGroups.update(groupId, { title: 'My trip' });
            await engine.sortWindow(win.id);
            return { sorted, title, groupId, joined, undoTitle, restored, afterRename: await snapshot(win.id) };
        } finally {
            await chrome.windows.remove(win.id);
            await chrome.storage.sync.clear();
        }
    }, [url('a', '/', 'Flights to Lima'), url('b', '/', 'Hotels in Lima'), url('c', '/', 'Lima travel guide'), url('d', '/', 'My notes')]);
    assert.equal(report.sorted.moved, 0, 'grouping alone is a change');
    assert.match(report.title, /grouped 2 tabs by activity/);
    assert.equal(report.joined, report.groupId);
    assert.match(report.undoTitle, /ungrouped 1 tab\b/);
    for (const snapshot of [report.restored, report.afterRename]) {
        const members = id => titles(snapshot.filter(tab => tab.groupId === id));
        assert.deepEqual(members(report.groupId), ['Flights to Lima', 'Hotels in Lima', 'My notes']);
        assert.deepEqual(members(-1), ['Lima travel guide']);
    }
});

test('a drag during group naming preserves Undo; manual removals are not grouped again', async () => {
    const report = await inExtension(async urls => {
        const win = await chrome.windows.create({ url: urls, focused: false });
        const update = chrome.tabGroups.update;
        try {
            await chrome.storage.sync.set({ groupByActivity: true });
            const [first] = await loaded(win.id);
            const before = await snapshot(win.id);
            // Chrome checks editability separately for tabs.group and tabGroups.update.
            // Let it perform the actual group operation, then interrupt the second call.
            chrome.tabGroups.update = async () => {
                chrome.tabGroups.update = update;
                throw new Error('Tabs cannot be edited right now (user may be dragging a tab).');
            };
            const sort = await engine.sortWindow(win.id);
            const groups = await chrome.tabGroups.query({ windowId: win.id });
            await engine.undoSort(win.id);
            const restored = await snapshot(win.id);
            await engine.sortWindow(win.id);
            const groupedAgain = await snapshot(win.id);
            await chrome.tabs.ungroup(first.id);
            await engine.sortWindow(win.id);
            const afterRemoval = await snapshot(win.id);
            await chrome.tabs.ungroup(afterRemoval.filter(t => t.groupId !== -1).map(t => t.id));
            await engine.sortWindow(win.id);
            return { sort, groups, before, restored, groupedAgain, afterRemoval, afterDissolve: await snapshot(win.id) };
        } finally {
            chrome.tabGroups.update = update;
            await chrome.windows.remove(win.id);
            await chrome.storage.sync.clear();
        }
    }, [url('a', '/', 'Flights to Perth'), url('b', '/', 'Perth hotels'), url('c', '/', 'Perth travel guide')]);
    assert.equal(report.sort.regrouped, 3);
    assert.deepEqual(report.groups.map(group => group.title), ['Travel']);
    assert.deepEqual(report.restored, report.before);
    assert.ok(report.groupedAgain.every(tab => tab.groupId !== -1), 'Undo allows grouping the same tabs again');
    const loose = tabs => titles(tabs.filter(tab => tab.groupId === -1));
    assert.deepEqual(loose(report.afterRemoval), ['Flights to Perth']);
    assert.deepEqual(loose(report.afterDissolve), titles(report.before));
});

test('Undo survives a blocked group name and a separate interruption restoring tab order', async () => {
    const report = await inExtension(async urls => {
        const win = await chrome.windows.create({ url: urls, focused: false });
        const update = chrome.tabGroups.update;
        const move = chrome.tabs.move;
        const blocked = async () => { throw new Error('Tabs cannot be edited right now (user may be dragging a tab).'); };
        try {
            await chrome.storage.sync.set({ groupByActivity: true });
            await loaded(win.id);
            const before = await snapshot(win.id);
            chrome.tabGroups.update = blocked;
            const sortError = await engine.sortWindow(win.id).catch(error => error.message);
            chrome.tabGroups.update = update;
            const grouped = await snapshot(win.id);
            chrome.tabs.move = blocked;
            const undoError = await engine.undoSort(win.id).catch(error => error.message);
            chrome.tabs.move = move;
            const ungrouped = await snapshot(win.id);
            await engine.undoSort(win.id);
            const restored = await snapshot(win.id);
            const again = await engine.sortWindow(win.id);
            return { before, sortError, grouped, undoError, ungrouped, restored, again };
        } finally {
            chrome.tabGroups.update = update;
            chrome.tabs.move = move;
            await chrome.windows.remove(win.id);
            await chrome.storage.sync.clear();
        }
    }, [url('a', '/', 'Flights to Rome'), url('b', '/', 'Notes'), url('c', '/', 'Hotels in Rome')]);
    assert.match(report.sortError, /cannot be edited/);
    assert.deepEqual(titles(report.grouped.filter(t => t.groupId !== -1)), ['Flights to Rome', 'Hotels in Rome']);
    assert.match(report.undoError, /cannot be edited/);
    assert.ok(report.ungrouped.every(tab => tab.groupId === -1));
    assert.deepEqual(report.restored, report.before);
    assert.equal(report.again.regrouped, 2);
});

test('Settings: site order puts pages side by side, not in groups, and sign-in screens are not a project', async () => {
    const [settings, win] = await Promise.all([
        context.waitForEvent('page'),
        inExtension(() => chrome.windows.create({ url: chrome.runtime.getURL('options.html'), focused: false })),
    ]);
    try {
        await settings.waitForURL(`chrome-extension://${extensionId}/options.html`);
        const before = await inExtension(async ({ id, urls }) => {
            for (const url of urls) await chrome.tabs.create({ windowId: id, url, active: false });
            await loaded(id);
            return snapshot(id);
        }, { id: win.id, urls: [
            url('z', '/1', 'Access Denied'), url('a', '/1', 'Access Denied'),
            url('z', '/2', 'Iniciar sesión'), url('a', '/2', 'Iniciar sesión'),
        ] });
        const result = settings.locator('#activity-result');
        const undo = settings.getByRole('button', { name: 'Undo last sort' });
        const snapshotHere = () => inExtension(id => snapshot(id), win.id);
        await settings.selectOption('#sortBy', 'custom');
        await result.filter({ hasText: /Saved/ }).waitFor();
        assert.match(await settings.locator('#sortBy-hint').innerText(), /side by side.*doesn.t create Chrome groups/);
        assert.deepEqual(await snapshotHere(), before);
        await settings.getByRole('button', { name: 'Sort this window' }).click();
        await result.filter({ hasText: /Sorted: moved/ }).waitFor();
        const adjacent = [before[0], before[1], before[3], before[2], before[4]];
        assert.deepEqual(await snapshotHere(), adjacent);
        await undo.click();
        await result.filter({ hasText: /Undone/ }).waitFor();
        assert.deepEqual(await snapshotHere(), before);

        await settings.getByRole('checkbox', { name: 'Group tabs by activity' }).check();
        const sort = settings.getByRole('button', { name: 'Sort and group this window' });
        await sort.click();
        await result.filter({ hasText: /No clear activity match among 4 tabs.*Moved/ }).waitFor();
        assert.deepEqual(await snapshotHere(), adjacent);
        await sort.click();
        await result.filter({ hasText: /Already sorted/ }).waitFor();
        await undo.press('Enter');
        await result.filter({ hasText: /Undone/ }).waitFor();
        assert.deepEqual(await snapshotHere(), before);
        await undo.click();
        await result.filter({ hasText: /Nothing to undo/ }).waitFor();
    } finally {
        await inExtension(async id => {
            await chrome.windows.remove(id);
            await chrome.storage.sync.clear();
        }, win.id);
    }
});

test('Settings: opt-in is safe, the button groups this window and explains a missing match', async t => {
    const [settings, win] = await Promise.all([
        context.waitForEvent('page'),
        inExtension(() => chrome.windows.create({ url: chrome.runtime.getURL('options.html'), focused: false })),
    ]);
    try {
        await settings.waitForURL(`chrome-extension://${extensionId}/options.html`);
        const checkbox = settings.getByRole('checkbox', { name: 'Group tabs by activity' });
        const sort = settings.getByRole('button', { name: 'Sort and group this window' });
        const other = await inExtension(async urls => {
            const { id } = await chrome.windows.create({ url: urls, focused: true });
            await loaded(id);
            return { id, before: await snapshot(id) };
        }, [url('z', '/', 'Flights to Seoul'), url('a', '/', 'Hotels in Seoul')]);
        t.after(() => inExtension(id => chrome.windows.remove(id), other.id));
        const add = url => inExtension(async ({ id, url }) => {
            await chrome.tabs.create({ windowId: id, url, active: false });
            await loaded(id);
            return snapshot(id);
        }, { id: win.id, url });
        const before = await add(url('a', '/', 'Flights to Lima'));
        assert.equal(await sort.isVisible(), false);
        await checkbox.check();
        const result = settings.locator('#activity-result');
        await result.filter({ hasText: /Saved.*Sort to apply/ }).waitFor();
        assert.deepEqual(await inExtension(id => snapshot(id), win.id), before);
        await sort.click();
        await result.filter({ hasText: /Only one web tab available.*two ungrouped tabs/ }).waitFor();
        assert.deepEqual(await inExtension(id => chrome.tabGroups.query({ windowId: id }), win.id), []);

        const pair = await add(url('b', '/', 'Hotels in Lima'));
        await sort.press('Enter');
        await settings.getByText(/grouped 2 tabs by activity/).waitFor();
        const groups = await inExtension(id => chrome.tabGroups.query({ windowId: id }), win.id);
        assert.deepEqual(groups.map(group => group.title), ['Travel']);
        assert.deepEqual(await inExtension(id => snapshot(id), other.id), other.before);
        await sort.click();
        await result.filter({ hasText: /Already grouped: Travel.*Already sorted/ }).waitFor();
        await checkbox.uncheck();
        await sort.waitFor({ state: 'hidden' });
        await settings.getByRole('button', { name: 'Undo last sort' }).click();
        await result.filter({ hasText: /Undone: ungrouped 2 tabs/ }).waitFor();
        assert.deepEqual(await inExtension(id => snapshot(id), win.id), pair);
        assert.deepEqual(await inExtension(id => snapshot(id), other.id), other.before);
    } finally {
        await inExtension(async id => {
            await chrome.windows.remove(id);
            await chrome.storage.sync.clear();
        }, win.id);
    }
});

test('Settings: eight unrelated X tabs form one Social group, repeat is stable and Undo restores the window', async () => {
    const handles = ['willow', 'quartz', 'otter', 'dune', 'lantern', 'wren', 'maple', 'coral'];
    const urls = handles.map(handle => `https://x.com/${handle}`);
    const pattern = 'https://x.com/**';
    const serve = route => route.fulfill({
        contentType: 'text/html',
        body: `<!doctype html><title>${new URL(route.request().url()).pathname.slice(1)} / X</title>`,
    });
    const [settings, win] = await Promise.all([
        context.waitForEvent('page'),
        inExtension(() => chrome.windows.create({ url: chrome.runtime.getURL('options.html'), focused: false })),
    ]);
    try {
        await context.route(pattern, serve);
        await settings.waitForURL(`chrome-extension://${extensionId}/options.html`);
        // The initial navigation of chrome.tabs.create can race Playwright's
        // attachment. Wait for a blank page first so interception is active.
        for (const url of urls) {
            const [post] = await Promise.all([
                context.waitForEvent('page'),
                inExtension(windowId => chrome.tabs.create({ windowId, url: 'about:blank', active: false }), win.id),
            ]);
            await post.goto(url);
        }
        const before = await inExtension(id => snapshot(id), win.id);
        assert.deepEqual(titles(before).slice(1), handles.map(handle => `${handle} / X`));

        const sort = settings.getByRole('button', { name: 'Sort and group this window' });
        const result = settings.locator('#activity-result');
        const state = () => inExtension(async id => ({
            groups: await chrome.tabGroups.query({ windowId: id }),
            tabs: await snapshot(id),
        }), win.id);
        await settings.getByRole('checkbox', { name: 'Group tabs by activity' }).check();
        await sort.click();
        await result.filter({ hasText: /\bSocial\b/ }).waitFor();
        const grouped = await state();
        assert.deepEqual(grouped.groups.map(group => group.title), ['Social']);
        const members = grouped.tabs.filter(tab => tab.groupId === grouped.groups[0].id);
        assert.deepEqual(members.map(tab => tab.url).sort(), urls.sort());

        await sort.click();
        await result.filter({ hasText: /Already grouped: Social/ }).waitFor();
        assert.deepEqual(await state(), grouped);
        const restored = await inExtension(async id => { await engine.undoSort(id); return snapshot(id); }, win.id);
        assert.deepEqual(restored, before);
    } finally {
        await inExtension(async id => {
            await chrome.windows.remove(id);
            await chrome.storage.sync.clear();
        }, win.id);
        await context.unroute(pattern, serve);
    }
});

test('Settings: categories stay local, override automatic matches and undo together after a repeat click', async () => {
    const [settings, win] = await Promise.all([
        context.waitForEvent('page'),
        inExtension(() => chrome.windows.create({ url: chrome.runtime.getURL('options.html'), focused: false })),
    ]);
    try {
        await settings.waitForURL(`chrome-extension://${extensionId}/options.html`);
        const before = await inExtension(async ({ id, urls }) => {
            for (const url of urls) await chrome.tabs.create({ windowId: id, url, active: false });
            await loaded(id);
            return snapshot(id);
        }, { id: win.id, urls: [
            url('garden', '/', 'Flights to Vienna'), url('a', '/', 'Flights to Lima'),
            url('shop', '/', 'Best monitors'), url('code', '/', 'API reference'),
            url('lab', '/', 'Weather forecast'), url('b', '/', 'Hotels in Lima'),
            url('c', '/', 'Monitor reviews'), url('d', '/', 'Raised beds — API docs'),
            url('e', '/', 'Pull requests'), url('f', '/', 'Weather forecast for Milan'),
        ] });
        const here = () => inExtension(id => snapshot(id), win.id);
        const toggle = settings.locator('#categories > summary');
        await toggle.click();
        const name = settings.getByLabel('Category name', { exact: true });
        const terms = settings.getByLabel('Sites or title phrases', { exact: true });
        await name.fill('Plants');
        await terms.fill('garden.localhost');
        await settings.getByRole('button', { name: 'Add category' }).click();
        await settings.getByRole('button', { name: 'Edit Plants' }).click();
        await name.fill('Garden');
        await terms.fill('garden.localhost, raised beds');
        await settings.getByRole('button', { name: 'Save changes' }).click();
        await inExtensionUntil(async () => (await chrome.storage.local.get('customCategories'))
            .customCategories?.[0]?.title === 'Garden');
        await settings.reload();
        await toggle.click();
        await settings.getByText('Garden', { exact: true }).waitFor();
        assert.deepEqual(await here(), before);
        assert.deepEqual(await inExtension(() => chrome.storage.sync.get(null)), {});

        await toggle.click();
        await settings.getByRole('checkbox', { name: 'Group tabs by activity' }).check();
        const sort = settings.getByRole('button', { name: 'Sort and group this window' });
        const result = settings.locator('#activity-result');
        await sort.click();
        await result.filter({ hasText: /and 2 more: grouped 10 tabs/ }).waitFor();
        const grouped = await here();
        const groups = await inExtension(id => chrome.tabGroups.query({ windowId: id }), win.id);
        const members = Object.fromEntries(groups.map(group => [
            group.title, titles(grouped.filter(tab => tab.groupId === group.id)).sort(),
        ]));
        assert.deepEqual(members, {
            Garden: ['Flights to Vienna', 'Raised beds — API docs'],
            Travel: ['Flights to Lima', 'Hotels in Lima'],
            Shopping: ['Best monitors', 'Monitor reviews'],
            Development: ['API reference', 'Pull requests'],
            Weather: ['Weather forecast', 'Weather forecast for Milan'],
        });
        assert.doesNotMatch(JSON.stringify(await inExtension(() => chrome.storage.session.get(null))),
            /raised beds|garden\\.localhost/i);
        await sort.click();
        await result.filter({ hasText: /Already grouped: .*and 2 more.*Already sorted/ }).waitFor();
        assert.deepEqual(await here(), grouped);
        await toggle.click();
        await settings.getByRole('button', { name: 'Remove Garden' }).click();
        await inExtensionUntil(async () => !(await chrome.storage.local.get('customCategories')).customCategories?.length);
        assert.deepEqual(await here(), grouped);
        await settings.getByRole('button', { name: 'Undo last sort' }).click();
        await result.filter({ hasText: /Undone: ungrouped 10 tabs/ }).waitFor();
        assert.deepEqual(await here(), before);
        assert.deepEqual(await inExtension(() => chrome.storage.sync.get(null)), { groupByActivity: true });
    } finally {
        await inExtension(async id => {
            await chrome.windows.remove(id);
            await chrome.storage.sync.clear();
            await chrome.storage.local.remove('customCategories');
        }, win.id);
    }
});

test('the settings page saves changes and disables custom-only settings', async () => {
    await page.goto(`chrome-extension://${extensionId}/options.html`);
    await inExtensionUntil(() => document.getElementById('sortBy')?.value === 'url');
    assert.equal(await page.isDisabled('#groupFrom'), true);
    await page.selectOption('#sortBy', 'custom');
    await inExtensionUntil(() => !document.getElementById('groupFrom').disabled);
    await page.click('text=Sort pinned tabs');
    await inExtensionUntil(() => document.getElementById('status').textContent === 'Saved');
    const stored = await inExtension(() => chrome.storage.sync.get(null));
    assert.equal(stored.sortBy, 'custom');
    assert.equal(stored.sortPinnedTabs, true);
});

test('withdrawing local sorting clears session history and disables actions without moving tabs', async () => {
    const before = await inExtension(async () => {
        const { id } = await chrome.windows.getCurrent();
        return snapshot(id);
    });
    await page.getByRole('checkbox', { name: 'Allow local sorting' }).uncheck();
    await page.locator('#access-result').filter({ hasText: /Local sorting is off/ }).waitFor();
    assert.equal(await page.locator('#settings').isVisible(), false);
    const after = await inExtension(async () => ({
        tabs: await snapshot((await chrome.windows.getCurrent()).id),
        session: await chrome.storage.session.get(null),
        local: await chrome.storage.local.get(null),
    }));
    assert.deepEqual(after.tabs, before);
    assert.deepEqual(after.session, {});
    assert.deepEqual(after.local, { allowSorting: false, rememberOpenTimes: false });
});

test('no errors in the console', () => {
    assert.deepEqual(errors, []);
});
