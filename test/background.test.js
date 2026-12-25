// Runs the real service worker (background.js, engine.js, feedback.js) against a fake chrome.* API
// backed by the tab strip model, to check the wiring, the toolbar feedback, and how sorting copes
// with a window changing mid-sort. Timers are simulated, so waits take no real time.
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { TabStrip } from './tab-strip.js';

mock.timers.enable({ apis: ['setTimeout'] });

const WINDOW_ID = 1;
const DEFAULT_TITLE = 'Sort tabs';
const listeners = {};
const event = name => ({
    addListener: listener => (listeners[name] ??= []).push(listener),
    removeListener: listener => { listeners[name] = listeners[name].filter(other => other !== listener); },
});
const fire = (name, ...args) => listeners[name].forEach(listener => listener(...args));

function storageArea(name) {
    const data = {};
    return {
        data,
        async get(keys) {
            if (keys === null || keys === undefined) return { ...data };
            if (typeof keys === 'string') keys = [keys];
            if (Array.isArray(keys)) return Object.fromEntries(keys.filter(key => key in data).map(key => [key, data[key]]));
            return { ...keys, ...Object.fromEntries(Object.keys(keys).filter(key => key in data).map(key => [key, data[key]])) };
        },
        async set(items) {
            const changes = Object.fromEntries(Object.entries(items).map(([key, newValue]) => [key, { oldValue: data[key], newValue }]));
            Object.assign(data, items);
            listeners['storage.onChanged']?.forEach(listener => listener(changes, name));
        },
        async remove(keys) {
            for (const key of [].concat(keys)) delete data[key];
        },
        async clear() {
            for (const key of Object.keys(data)) delete data[key];
        },
    };
}

const browser = {
    strip: null,
    meta: new Map(),
    groups: [],
    activeTabId: null,
    badges: new Map(), // tab id -> { text, color, title } on the toolbar icon
    menus: new Map(),
    openedTabs: [],
    beforeMove: null,
    reset(tabs, groups = []) {
        this.strip = new TabStrip(tabs);
        this.meta = new Map(tabs.map(tab => [tab.id, tab]));
        this.groups = groups;
        this.activeTabId = tabs[0].id;
        this.badges.clear();
    },
    get urls() {
        return this.strip.ids.map(id => this.meta.get(id).url);
    },
    badge(tabId) {
        if (!this.badges.has(tabId)) this.badges.set(tabId, {});
        return this.badges.get(tabId);
    },
};

globalThis.chrome = {
    action: {
        onClicked: event('action.onClicked'),
        setBadgeText: async ({ tabId, text }) => { browser.badge(tabId).text = text; },
        setBadgeBackgroundColor: async ({ tabId, color }) => { browser.badge(tabId).color = color; },
        setBadgeTextColor: async () => {},
        setTitle: async ({ tabId, title }) => { browser.badge(tabId).title = title; },
    },
    commands: { onCommand: event('commands.onCommand') },
    contextMenus: {
        onClicked: event('contextMenus.onClicked'),
        create: props => browser.menus.set(props.id, { ...props }),
        removeAll: callback => { browser.menus.clear(); callback(); },
        update: (id, props, callback) => { Object.assign(browser.menus.get(id), props); callback(); },
    },
    runtime: {
        onInstalled: event('runtime.onInstalled'),
        onMessage: event('runtime.onMessage'),
        OnInstalledReason: { INSTALL: 'install', UPDATE: 'update' },
        getManifest: () => ({ action: { default_title: DEFAULT_TITLE } }),
        openOptionsPage: async () => browser.openedTabs.push('options.html'),
    },
    storage: { onChanged: event('storage.onChanged'), local: storageArea('local'), sync: storageArea('sync'), session: storageArea('session') },
    windows: { onRemoved: event('windows.onRemoved'), getLastFocused: async () => ({ id: WINDOW_ID }) },
    tabs: {
        onCreated: event('tabs.onCreated'),
        onRemoved: event('tabs.onRemoved'),
        onReplaced: event('tabs.onReplaced'),
        onAttached: event('tabs.onAttached'),
        onDetached: event('tabs.onDetached'),
        onUpdated: event('tabs.onUpdated'),
        create: async props => browser.openedTabs.push(props.url),
        query: async ({ windowId, active }) => {
            assert.equal(windowId, WINDOW_ID);
            const tabs = browser.strip.tabs.map((tab, index) => ({ ...browser.meta.get(tab.id), ...tab, index, windowId }));
            return active ? tabs.filter(tab => tab.id === browser.activeTabId) : tabs;
        },
        move: async (tabIds, { index }) => {
            browser.beforeMove?.();
            browser.strip.moveTabs([].concat(tabIds), index);
        },
    },
    tabGroups: {
        query: async () => browser.groups,
        move: async (groupId, { index }) => {
            browser.beforeMove?.();
            browser.strip.moveGroup(groupId, index);
        },
    },
};

// The ordinary sorting fixtures represent a user who agreed on this device.
chrome.storage.local.data.allowSorting = true;
await import('../src/background.js');

// Lets the service worker run, moving the simulated clock forward 10 ms at a time.
async function until(condition, timeout = 5000) {
    for (let elapsed = 0; !condition(); elapsed += 10) {
        if (elapsed > timeout) throw new Error(`Timed out waiting for: ${condition}`);
        await new Promise(resolve => setImmediate(resolve));
        mock.timers.tick(10);
    }
}

const tabs = urls => urls.map((url, index) => ({ id: index + 1, url, title: url.toUpperCase(), groupId: -1 }));
const UNSORTED = ['https://c.com/', 'https://a.com/', 'https://d.com/', 'https://b.com/'];
const SORTED = ['https://a.com/', 'https://b.com/', 'https://c.com/', 'https://d.com/'];
const click = () => fire('action.onClicked', { windowId: WINDOW_ID });
const undo = () => fire('contextMenus.onClicked', { menuItemId: 'undo' }, { windowId: WINDOW_ID });
const sameUrls = expected => () => browser.urls.join() === expected.join();
const badge = () => browser.badges.get(browser.activeTabId) ?? {};
const requestAccess = choice => new Promise(resolve => fire('runtime.onMessage',
    { type: 'set-access', ...choice }, { tab: { windowId: WINDOW_ID } }, resolve));
const changeAccess = async choice => assert.deepEqual(await requestAccess(choice), { ok: true });

test('installing creates the menu and opens the user guide', async () => {
    fire('runtime.onInstalled', { reason: 'install' });
    await until(() => browser.menus.size === 6);
    assert.deepEqual([...browser.menus.keys()], ['undo', 'sortBy:title', 'sortBy:url', 'sortBy:custom', 'sortBy:lastAccessed', 'sortBy:openedAt']);
    assert.equal(browser.menus.get('sortBy:url').checked, true);
    assert.equal(browser.menus.get('sortBy:openedAt').enabled, false);
    assert.deepEqual(browser.openedTabs, ['userguide.html']);
});

test('clicking the icon sorts the window, and "Undo last sort" restores it', async () => {
    browser.reset(tabs(UNSORTED));
    click();
    await until(sameUrls(SORTED));
    undo();
    await until(sameUrls(UNSORTED));
});

test('the icon shows how many tabs moved, or ✓ when none had to', async () => {
    browser.reset(tabs(UNSORTED));
    click();
    await until(() => badge().text === '2');
    assert.match(badge().title, /^Sorted: moved 2 of 4 tabs in \d+ ms\. Right-click to undo\.$/);
    assert.equal(badge().color, '#0d9488');
    click();
    await until(() => badge().text === '✓');
    assert.equal(badge().title, 'Already sorted: none of the 4 tabs needed to move.');
});

test('undo shows what it did, and says when there is nothing to undo', async () => {
    browser.reset(tabs(UNSORTED));
    click();
    await until(sameUrls(SORTED));
    undo();
    await until(() => badge().title === 'Undone: moved 2 tabs back.');
    assert.equal(badge().text, '2');
    assert.equal(badge().color, '#5f6368');
    undo();
    await until(() => badge().text === '–');
    assert.equal(badge().title, 'Nothing to undo in this window.');
});

test('grouping explains protected tabs without revealing a manual label or counting Settings', async t => {
    await chrome.storage.sync.set({ groupByActivity: true });
    t.after(() => chrome.storage.sync.set({ groupByActivity: false }));
    const [pin, manual, left, right, settings] = tabs([
        'https://a.com/', 'https://b.com/', 'https://c.com/', 'https://d.com/', 'chrome-extension://neat/options.html',
    ]);
    pin.pinned = true;
    manual.groupId = 41;
    left.splitViewId = right.splitViewId = 3;
    browser.reset([pin, manual, left, right, settings], [{ id: 41, title: 'Private name' }]);
    click();
    await until(() => badge().title);
    assert.match(badge().title, /No loose web tabs.*Skipped 4 tabs/);
    assert.doesNotMatch(badge().title, /Private name/);
    assert.equal(browser.strip.tabs.find(tab => tab.id === manual.id).groupId, 41);
});

test('the badge clears after a few seconds', async () => {
    browser.reset(tabs(UNSORTED));
    click();
    await until(() => badge().text === '2');
    mock.timers.tick(3900);
    assert.equal(badge().text, '2');
    mock.timers.tick(200);
    assert.equal(badge().text, '');
    assert.equal(badge().title, DEFAULT_TITLE);
});

test('picking a sort order from the menu saves it and sorts', async () => {
    browser.reset(tabs(['https://a.com/', 'https://b.com/']).map((tab, i) => ({ ...tab, title: ['Banana', 'Apple'][i] })));
    fire('contextMenus.onClicked', { menuItemId: 'sortBy:title' }, { windowId: WINDOW_ID });
    await until(sameUrls(['https://b.com/', 'https://a.com/']));
    assert.equal(chrome.storage.sync.data.sortBy, 'title');
    assert.equal(browser.menus.get('sortBy:title').checked, true);
    await chrome.storage.sync.set({ sortBy: 'url' });
    assert.equal(browser.menus.get('sortBy:url').checked, true);
    click();
    await until(sameUrls(['https://a.com/', 'https://b.com/']));
});

test('without permission the toolbar and shortcuts go to Settings without reading or rearranging tabs', async t => {
    browser.reset(tabs(UNSORTED));
    await changeAccess({ allowSorting: false });
    t.after(() => changeAccess({ allowSorting: true }));
    const query = t.mock.method(chrome.tabs, 'query');
    const before = browser.openedTabs.length;
    click();
    fire('commands.onCommand', 'undo-sort', undefined);
    fire('contextMenus.onClicked', { menuItemId: 'sortBy:title' }, { windowId: WINDOW_ID });
    await until(() => browser.openedTabs.length === before + 3);
    assert.deepEqual(browser.openedTabs.slice(before), ['options.html', 'options.html', 'options.html']);
    assert.equal(query.mock.callCount(), 0);
    assert.deepEqual(browser.urls, UNSORTED);
    assert.deepEqual(chrome.storage.session.data, {});
});

test('sync cannot grant opening-time access; withdrawal drains replacements and preserves Undo', async t => {
    browser.reset(tabs(UNSORTED));
    t.after(async () => {
        await chrome.storage.sync.remove('rememberOpenTimes');
        await chrome.storage.sync.set({ sortBy: 'url' });
    });
    await chrome.storage.sync.set({ sortBy: 'openedAt', rememberOpenTimes: true });
    fire('tabs.onCreated', { get id() { assert.fail('inspected a tab before consent'); } });
    click();
    await until(sameUrls(SORTED));
    assert.equal(browser.menus.get('sortBy:openedAt').enabled, false);
    await changeAccess({ rememberOpenTimes: true });
    assert.equal(browser.menus.get('sortBy:openedAt').enabled, true);
    fire('tabs.onCreated', { id: 42 });
    await until(() => chrome.storage.session.data['opened:42'] !== undefined);
    fire('tabs.onReplaced', 43, 42);
    await changeAccess({ rememberOpenTimes: false });
    fire('tabs.onCreated', { get url() { assert.fail('inspected a tab after withdrawal'); } });
    assert.equal(browser.menus.get('sortBy:openedAt').enabled, false);
    assert.equal(chrome.storage.sync.data.sortBy, 'openedAt');
    assert.ok(!Object.keys(chrome.storage.session.data).some(key => key.startsWith('opened:')));
    undo();
    await until(sameUrls(UNSORTED));
});

test('retrying a failed withdrawal clears the old records before reporting success', async t => {
    await changeAccess({ rememberOpenTimes: true });
    fire('tabs.onCreated', { id: 71 });
    const session = chrome.storage.session;
    await until(() => session.data['opened:71'] !== undefined);
    t.mock.method(session, 'remove', async () => { throw new Error('Storage unavailable'); }, { times: 1 });
    const failed = await requestAccess({ rememberOpenTimes: false });
    assert.match(failed.error, /Storage unavailable/);
    assert.ok('opened:71' in session.data);
    await changeAccess({ rememberOpenTimes: false });
    assert.ok(!('opened:71' in session.data));
});

test('closing a window during a pending save cannot leave Undo behind', async t => {
    browser.reset(tabs(UNSORTED));
    const { set } = chrome.storage.session;
    t.mock.method(chrome.storage.session, 'set', async items => {
        fire('windows.onRemoved', WINDOW_ID);
        await new Promise(resolve => setImmediate(resolve));
        await set(items);
    }, { times: 1 });
    click();
    await until(sameUrls(SORTED));
    undo();
    await until(() => badge().title === 'Nothing to undo in this window.');
    assert.deepEqual(browser.urls, SORTED);
});

async function setupDateSort(t) {
    const session = chrome.storage.session;
    chrome.storage.session = storageArea('session');
    t.after(async () => {
        await changeAccess({ rememberOpenTimes: false });
        chrome.storage.session = session;
        await chrome.storage.sync.set({ sortBy: 'url' });
    });
    await changeAccess({ rememberOpenTimes: true });
    fire('runtime.onInstalled', { reason: 'update' });
    await until(() => browser.menus.get('sortBy:openedAt')?.enabled);
}

test('Date opened keeps the original date through tab replacement and forgets closed tabs', async t => {
    await setupDateSort(t);
    const [unknown, older, newer] = tabs(['https://a.com/', 'https://b.com/', 'https://c.com/']);
    browser.reset([unknown, older, newer]);
    let now = Date.UTC(2026, 0, 1);
    t.mock.method(Date, 'now', () => now);
    fire('tabs.onCreated', { id: 42, windowId: WINDOW_ID });
    now += 7 * 86400000;
    fire('tabs.onCreated', { ...newer, openerTabId: 42 }); // A duplicate already has a page.
    fire('tabs.onReplaced', older.id, 42);
    fire('contextMenus.onClicked', { menuItemId: 'sortBy:openedAt' }, { windowId: WINDOW_ID });
    await until(sameUrls([newer.url, older.url, unknown.url]));
    assert.equal(chrome.storage.sync.data.sortBy, 'openedAt');
    undo();
    await until(sameUrls([unknown.url, older.url, newer.url]));
    for (const { id } of [older, newer]) fire('tabs.onRemoved', id, { windowId: WINDOW_ID });
    await until(() => Object.keys(chrome.storage.session.data).length === 0);
});

test('restored tabs keep their order after a new tab opens during the date lookup', async t => {
    await setupDateSort(t);
    const [first, second, fresh] = tabs(['https://z.com/', 'https://a.com/', 'https://b.com/']);
    browser.reset([first, second]);
    let now = Date.UTC(2026, 0, 1);
    t.mock.method(Date, 'now', () => now++);
    // Restoring a window emits creation events even for pages Chrome hasn't reloaded yet.
    fire('tabs.onCreated', { ...first, status: 'loading', pendingUrl: first.url });
    fire('tabs.onCreated', { ...second, status: 'unloaded' });

    // The initial snapshot needs no moves. It must still be retried if it's now stale.
    const { get } = chrome.storage.session;
    t.mock.method(chrome.storage.session, 'get', keys => {
        browser.meta.set(fresh.id, fresh);
        browser.strip.tabs.push({ id: fresh.id, pinned: false, groupId: -1, splitViewId: -1 });
        fire('tabs.onCreated', { id: fresh.id, windowId: WINDOW_ID, url: '', pendingUrl: fresh.url });
        return get(keys);
    }, { times: 1 });
    fire('contextMenus.onClicked', { menuItemId: 'sortBy:openedAt' }, { windowId: WINDOW_ID });
    await until(sameUrls([fresh.url, first.url, second.url]));
    undo();
    await until(sameUrls([first.url, second.url, fresh.url]));
});

test('the undo shortcut works without a tab', async () => {
    browser.reset(tabs(UNSORTED));
    click();
    await until(sameUrls(SORTED));
    fire('commands.onCommand', 'undo-sort', undefined);
    await until(sameUrls(UNSORTED));
});

test('rapid clicks run one at a time, and undo goes back to before the first', async () => {
    browser.reset(tabs(UNSORTED));
    click();
    click();
    click();
    await until(sameUrls(SORTED));
    await until(() => badge().text === '✓'); // the extra clicks found nothing to move
    undo();
    await until(sameUrls(UNSORTED));
});

test('sorting retries while the user is dragging a tab', async () => {
    browser.reset(tabs(UNSORTED));
    let refusals = 2;
    browser.beforeMove = () => {
        if (refusals-- > 0) throw new Error('Tabs cannot be edited right now (user may be dragging a tab).');
    };
    click();
    await until(sameUrls(SORTED));
    browser.beforeMove = null;
});

test('a tab opened mid-sort gets sorted too', async () => {
    browser.reset(tabs(['https://e.com/', 'https://c.com/', 'https://a.com/', 'https://d.com/', 'https://b.com/']));
    browser.beforeMove = () => {
        browser.beforeMove = null;
        browser.meta.set(99, { id: 99, url: 'https://aa.com/', title: 'AA', groupId: -1 });
        browser.strip.tabs.push({ id: 99, pinned: false, groupId: -1, splitViewId: -1 });
    };
    click();
    await until(sameUrls(['https://a.com/', 'https://aa.com/', 'https://b.com/', 'https://c.com/', 'https://d.com/', 'https://e.com/']));
});
