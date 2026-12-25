import { forgetWindow, sortWindow, undoSort } from './engine.js';
import { showSorted, showUndone } from './feedback.js';
import { forgetOpenTimes, trackOpenTimes } from './open-times.js';
import { DEFAULT_SETTINGS, loadAccess, loadSettings } from './settings.js';

const UNDO_MENU_ID = 'undo';
const SORT_BY_MENU_PREFIX = 'sortBy:';
const SORT_BY_MENU_TITLES = {
    title: 'Sort by title',
    url: 'Sort by URL',
    custom: 'Sort by site (custom)',
    lastAccessed: 'Sort by recently used',
    openedAt: 'Sort by date opened',
};

// Sorts and undos run one at a time, so a double-click or a held-down shortcut can't interleave
// two runs in the same window.
let queue = Promise.resolve();
function enqueue(task) {
    const result = queue.then(task);
    queue = result.catch(error => console.error('Neat Tab Sorter:', error));
    return result;
}

async function windowIdOf(tab) {
    return tab?.windowId ?? (await chrome.windows.getLastFocused()).id;
}

// Only the worker writes local consent. Serialize changes with actions, so a
// completed withdrawal cannot be followed by an older sort saving new state.
const access = loadAccess();
trackOpenTimes(access);

async function changeAccess(change) {
    const current = await access;
    const next = { ...current };
    if (typeof change.allowSorting === 'boolean') {
        next.allowSorting = change.allowSorting;
        if (!next.allowSorting) next.rememberOpenTimes = false;
    } else if (current.allowSorting && typeof change.rememberOpenTimes === 'boolean') {
        next.rememberOpenTimes = change.rememberOpenTimes;
    } else {
        throw new Error('Allow local sorting before enabling opening times.');
    }

    // Retry cleanup on every withdrawal, even if a previous delete failed
    // after we stopped accepting events.
    if (!next.allowSorting || change.rememberOpenTimes === false) {
        current.rememberOpenTimes = false;
        await forgetOpenTimes();
    }
    if (!next.allowSorting) await chrome.storage.session.clear();
    await chrome.storage.local.set(next);
    Object.assign(current, next);
    const { sortBy } = await loadSettings();
    updateMenu('openedAt', { enabled: current.rememberOpenTimes });
    updateMenu(sortBy, { checked: true });
}

async function run(tab, undoing = false, sortBy) {
    const { allowSorting, rememberOpenTimes } = await access;
    if (!allowSorting || (sortBy === 'openedAt' && !rememberOpenTimes)) {
        await chrome.runtime.openOptionsPage();
        return 'Review your local choices in Settings first. No tabs moved.';
    }
    const windowId = await windowIdOf(tab);
    if (undoing) return showUndone(windowId, await undoSort(windowId));
    if (sortBy) await chrome.storage.sync.set({ sortBy });
    return showSorted(windowId, await sortWindow(windowId));
}

// Toolbar icon click, or the "Sort tabs" keyboard shortcut (_execute_action).
chrome.action.onClicked.addListener(tab => enqueue(() => run(tab)));

// Settings uses the same queue as the toolbar, always in the sender's window.
chrome.runtime.onMessage.addListener((message, sender, respond) => {
    if (!sender.tab) return;
    if (message?.type === 'set-access') {
        enqueue(() => changeAccess(message)).then(() => respond({ ok: true }), error => respond({ error: error.message }));
        return true;
    }
    if (message !== 'sort-this-window' && message !== 'undo-this-window') return;
    const undoing = message === 'undo-this-window';
    enqueue(() => run(sender.tab, undoing)).then(respond, error =>
        respond(`${undoing ? 'Undo' : 'Sort'} interrupted. Check your tabs before retrying. ${error.message}`));
    return true; // Keep the response channel open until the action finishes.
});

chrome.commands.onCommand.addListener((command, tab) => {
    if (command === 'undo-sort') enqueue(() => run(tab, true));
});

chrome.contextMenus.onClicked.addListener(({ menuItemId }, tab) => {
    if (menuItemId === UNDO_MENU_ID) {
        enqueue(() => run(tab, true));
    } else if (menuItemId.startsWith(SORT_BY_MENU_PREFIX)) {
        // Picking a sort order makes it the default and sorts right away.
        const sortBy = menuItemId.slice(SORT_BY_MENU_PREFIX.length);
        enqueue(() => run(tab, false, sortBy));
    }
});

function updateMenu(sortBy, properties) {
    chrome.contextMenus.update(SORT_BY_MENU_PREFIX + sortBy, properties, () => chrome.runtime.lastError);
}

chrome.storage.onChanged.addListener(async (changes, area) => {
    if (area !== 'sync' || !changes.sortBy) return;
    let sortBy = changes.sortBy.newValue ?? DEFAULT_SETTINGS.sortBy;
    if (sortBy === 'openedAt' && !(await access).rememberOpenTimes) sortBy = DEFAULT_SETTINGS.sortBy;
    if (sortBy in SORT_BY_MENU_TITLES) updateMenu(sortBy, { checked: true });
});

// A sort already in progress may still be saving its Undo snapshot.
chrome.windows.onRemoved.addListener(id => enqueue(async () => {
    if ((await access).allowSorting) await forgetWindow(id);
}));

chrome.runtime.onInstalled.addListener(({ reason }) => {
    createMenus().catch(error => console.error('Neat Tab Sorter:', error));
    if (reason === chrome.runtime.OnInstalledReason.INSTALL) chrome.tabs.create({ url: 'userguide.html' });
});

// Items on the toolbar icon's right-click menu (Chrome allows up to 6).
async function createMenus() {
    const { sortBy, rememberOpenTimes } = await loadSettings();
    await new Promise(resolve => chrome.contextMenus.removeAll(resolve));
    chrome.contextMenus.create({ id: UNDO_MENU_ID, title: 'Undo last sort', contexts: ['action'] });
    for (const [mode, title] of Object.entries(SORT_BY_MENU_TITLES)) {
        chrome.contextMenus.create({
            id: SORT_BY_MENU_PREFIX + mode,
            title,
            type: 'radio',
            enabled: mode !== 'openedAt' || rememberOpenTimes,
            checked: mode === sortBy,
            contexts: ['action'],
        });
    }
}
