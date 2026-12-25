// Only sorting preferences sync. Neither a synced choice nor an upgrade grants access.
export const DEFAULT_SETTINGS = Object.freeze({
    sortBy: 'url', // 'title' | 'url' | 'custom' | 'lastAccessed' | 'openedAt'
    sortPinnedTabs: false,
    groupSuspendedTabs: false,
    groupByActivity: false,
    sortGroupsByTitle: true,
    sortTabsInGroups: true,
    groupFrom: 'leftToRight', // "custom" only: 'leftToRight' | 'rightToLeft'
    preserveOrderWithinGroups: true, // "custom" only
});

export async function loadAccess() {
    const local = await chrome.storage.local.get(['allowSorting', 'rememberOpenTimes']);
    const allowSorting = local.allowSorting === true;
    return { allowSorting, rememberOpenTimes: allowSorting && local.rememberOpenTimes === true };
}

export async function setAccess(name, enabled) {
    const { error } = await chrome.runtime.sendMessage({ type: 'set-access', [name]: enabled });
    if (error) throw new Error(error);
}

export async function loadSettings() {
    const [settings, access] = await Promise.all([chrome.storage.sync.get(DEFAULT_SETTINGS), loadAccess()]);
    if (settings.sortBy === 'openedAt' && !access.rememberOpenTimes) {
        settings.sortBy = DEFAULT_SETTINGS.sortBy;
        settings.dateFallback = true;
    }
    return Object.assign(settings, access);
}
