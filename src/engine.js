// Applies sort plans to real windows, and remembers each window's previous order for undo.
import { loadOpenTimes } from './open-times.js';
import { loadSettings } from './settings.js';
import { planRestore, planSort } from './sort.js';

const MAX_ATTEMPTS = 10;
const TAB_STRIP_BUSY = /cannot be edited right now/i; // the user is dragging a tab

const undoKey = windowId => `undo:${windowId}`;

/** Sorts a window. Returns what it did: { moved, total, ms }, where moved is 0 if it was already sorted. */
export async function sortWindow(windowId) {
    const settings = await loadSettings();
    return rearrange(
        windowId,
        async ({ tabs, groups }) => {
            if (settings.sortBy === 'openedAt') await loadOpenTimes(tabs);
            return planSort(tabs, groups, settings);
        },
        // Remember the order from before the first move, so the sort can be undone.
        order => chrome.storage.session.set({ [undoKey(windowId)]: order }),
    );
}

/**
 * Puts a window's tabs back the way they were before its last sort. Returns what it did, like
 * sortWindow(), or null if there's nothing to undo.
 */
export async function undoSort(windowId) {
    const key = undoKey(windowId);
    const { [key]: saved } = await chrome.storage.session.get(key);
    if (!saved) return null;
    const result = await rearrange(windowId, ({ tabs }) => planRestore(tabs, saved));
    await chrome.storage.session.remove(key);
    return result;
}

export function forgetWindow(windowId) {
    return chrome.storage.session.remove(undoKey(windowId));
}

/**
 * Plans and makes the moves for a window, then checks the result. If the window changes under us
 * (a tab is opened or closed mid-sort, or the user grabs a tab), it stops and re-plans from the new state.
 * Returns how many tabs it moved, out of how many, and how long it took in milliseconds.
 */
async function rearrange(windowId, makePlan, beforeFirstMove) {
    const start = performance.now();
    let started = false;
    let moved = 0;
    for (let attempt = 1; ; attempt++) {
        const changes = watchWindow(windowId); // from before it's read, so no change is missed
        try {
            const state = await readWindow(windowId);
            const { moves, order, movedTabs } = await makePlan(state);
            // A tab may have opened while we read the dates, even if the old window needed no moves.
            checkWindow(changes);
            const result = () => ({ moved, total: state.tabs.length, ms: performance.now() - start });
            if (!moves.length) return result();
            if (!started) {
                started = true;
                await beforeFirstMove?.(state.tabs.map(tab => tab.id));
            }
            let failure = null;
            await applyMoves(moves, changes).catch(error => { failure = error; });
            const { tabs } = await readWindow(windowId, { tabsOnly: true });
            const strays = await returnStrays(moves, state.tabs, tabs);
            if (failure) throw failure;
            moved += movedTabs;
            if (!strays && tabs.length === order.length && tabs.every((tab, index) => tab.id === order[index])) return result();
            if (attempt >= MAX_ATTEMPTS) throw new Error(`Window ${windowId} kept changing while it was being sorted`);
        } catch (error) {
            if (attempt >= MAX_ATTEMPTS) throw error;
            if (TAB_STRIP_BUSY.test(error?.message)) await wait(250);
            else if (changes.seen) await wait(100); // several tabs may be opening or closing
        } finally {
            changes.stop();
        }
    }
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Notices tabs being opened, closed, regrouped, pinned, or dragged in or out of a window. From then
 * on the indices of the moves that are left are off, and a tab moved to the middle of a tab group
 * joins it.
 */
function watchWindow(windowId) {
    const changes = { seen: false, stop: () => watched.forEach(([event, listener]) => event.removeListener(listener)) };
    const note = id => { if (id === windowId) changes.seen = true; };
    const watched = [
        [chrome.tabs.onCreated, tab => note(tab.windowId)],
        [chrome.tabs.onRemoved, (tabId, { windowId: id }) => note(id)],
        [chrome.tabs.onAttached, (tabId, { newWindowId }) => note(newWindowId)],
        [chrome.tabs.onDetached, (tabId, { oldWindowId }) => note(oldWindowId)],
        [chrome.tabs.onUpdated, (tabId, info, tab) => { if ('groupId' in info || 'pinned' in info) note(tab.windowId); }],
    ];
    watched.forEach(([event, listener]) => event.addListener(listener));
    return changes;
}

/**
 * A move may already be on its way when the window changes, and drop its tab into the wrong group.
 * Puts those tabs back in the group they were in (or in none). Returns how many there were.
 */
async function returnStrays(moves, before, after) {
    const moving = new Set(moves.flatMap(move => move.tabIds ?? []));
    const groupOf = new Map(before.map(tab => [tab.id, tab.groupId]));
    const strays = after.filter(tab => moving.has(tab.id) && tab.groupId !== groupOf.get(tab.id));
    for (const { id } of strays) {
        const groupId = groupOf.get(id);
        // The tab or its group may be gone by now.
        await (groupId === -1 ? chrome.tabs.ungroup(id) : chrome.tabs.group({ groupId, tabIds: id })).catch(() => {});
    }
    return strays.length;
}

async function readWindow(windowId, { tabsOnly = false } = {}) {
    const [tabs, groups] = await Promise.all([
        chrome.tabs.query({ windowId }),
        // chrome.tabGroups is missing in browsers without tab groups.
        tabsOnly || !chrome.tabGroups ? [] : chrome.tabGroups.query({ windowId }),
    ]);
    return { tabs: tabs.sort((a, b) => a.index - b.index), groups };
}

function checkWindow(changes) {
    if (changes.seen) throw new Error('The window changed while it was being sorted');
}

// Each move depends on the ones before it, so they're made strictly in order.
async function applyMoves(moves, changes) {
    for (const move of moves) {
        checkWindow(changes);
        if (move.groupId !== undefined) await chrome.tabGroups.move(move.groupId, { index: move.index });
        else await chrome.tabs.move(move.tabIds.length === 1 ? move.tabIds[0] : move.tabIds, { index: move.index });
    }
}
