// Applies sort plans to real windows, and remembers each window's previous order for undo.
import { activityClassifier, planActivityGroups } from './activities.js';
import { loadOpenTimes } from './open-times.js';
import { loadSettings } from './settings.js';
import { planRestore, planSort } from './sort.js';

const MAX_ATTEMPTS = 10;
const TAB_STRIP_BUSY = /cannot be edited right now/i; // the user is dragging a tab

const undoKey = windowId => `undo:${windowId}`;
const activityKey = windowId => `activities:${windowId}`;

/** Sorts a window. Reports tab moves and changes of group membership separately. */
export async function sortWindow(windowId) {
    const settings = await loadSettings();
    const activity = settings.groupByActivity && chrome.tabGroups ? await activityGrouper(windowId) : null;
    const result = await rearrange(windowId, {
        regroup: activity?.regroup,
        makePlan: async ({ tabs, groups }) => {
            if (settings.sortBy === 'openedAt') await loadOpenTimes(tabs);
            return planSort(tabs, groups, settings);
        },
        // Grouping can move tabs too. Never replace its earlier snapshot or save a no-op.
        beforeFirstMove: order => chrome.storage.session.set({ [undoKey(windowId)]: { order } }),
    });
    result.groupByActivity = settings.groupByActivity;
    result.groupNames = activity?.names();
    result.groupCounts = activity?.counts;
    return result;
}

/**
 * Puts a window's tabs back the way they were before its last sort. Returns what it did, like
 * sortWindow(), or null if there's nothing to undo.
 */
export async function undoSort(windowId) {
    const key = undoKey(windowId);
    const { [key]: saved } = await chrome.storage.session.get(key);
    if (!saved) return null;
    const released = saved.additions && new Set();
    let result;
    try {
        result = await rearrange(windowId, {
            regroup: saved.additions && (state => undoGrouping(state, saved, released)),
            makePlan: ({ tabs }) => planRestore(tabs, saved.order),
        });
    } finally {
        // Undo may have ungrouped tabs even if a drag then blocked the moves.
        // Make those tabs eligible again, but respect manual removals.
        if (released?.size) {
            const activity = activityKey(windowId);
            const { [activity]: history } = await chrome.storage.session.get(activity);
            // Closing the window during Undo also removes its history.
            if (history) {
                history.placements = history.placements.filter(([id]) => !released.has(id));
                await chrome.storage.session.set({ [activity]: history });
            }
        }
    }
    await chrome.storage.session.remove(key);
    return result;
}

export function forgetWindow(windowId) {
    return chrome.storage.session.remove([undoKey(windowId), activityKey(windowId)]);
}

// A handmade group can have the same name. Only reuse a group we created in this
// window and session, and let the user take it over by renaming, recoloring or sharing it.
function stillOurs(groups, entry, unnamedId) {
    return groups.some(group => group.id === entry.id && !group.shared && (
        (group.title === entry.title && group.color === entry.color) ||
        (group.id === unnamedId && !group.title)
    ));
}

async function activityGrouper(windowId) {
    const key = activityKey(windowId);
    const [{ [key]: history = { groups: [], placements: [] } }, { customCategories }] = await Promise.all([
        chrome.storage.session.get(key),
        chrome.storage.local.get('customCategories'),
    ]);
    const classify = activityClassifier(customCategories);
    // Remember where each tab was placed: a tab moved by hand to another
    // topic must not become evidence for that topic on the next sort.
    const placed = new Map(history.placements);
    const undo = { additions: [] };
    const counts = {};
    const save = () => chrome.storage.session.set({ [undoKey(windowId)]: undo, [key]: history });
    let pending;

    // Report only Neat's labels. On a repeat click, show the groups we
    // still manage so "nothing new" isn't mistaken for "nothing grouped".
    return {
        regroup,
        counts,
        names: () => (undo.additions.length ? undo.additions : history.groups).map(entry => entry.title),
    };

    async function regroup({ tabs, groups }) {
        if (!pending) {
            history.groups = history.groups.filter(entry => stillOurs(groups, entry));
            const next = planActivityGroups(tabs, { existing: history.groups, placed, groups, counts, classify }).find(match =>
                !undo.additions.some(entry => entry.title === match.title));
            if (!next) return 0;

            const { title, tabIds } = next;
            const target = history.groups.find(entry => entry.title === title);
            // Editing the list can change a category's suggested color, not the live group's.
            const color = target?.color ?? next.color;
            const id = await chrome.tabs.group(target
                ? { tabIds, groupId: target.id }
                : { tabIds, createProperties: { windowId } });
            undo.order ??= tabs.map(tab => tab.id);
            undo.additions.push({ id, title, color, tabIds });
            for (const tabId of tabIds) placed.set(tabId, id);
            history.placements = tabs.filter(tab => placed.has(tab.id)).map(tab => [tab.id, placed.get(tab.id)]);
            if (!target) history.groups.push({ id, title, color });
            pending = { id, title, color, count: tabIds.length, needsName: !target };
        } else {
            // A drag can interrupt us after Chrome grouped the tabs. Resume that
            // operation rather than skipping its now-grouped tabs and losing Undo.
            const group = groups.find(group => group.id === pending.id);
            if (!group || group.shared || group.title) pending.needsName = false;
        }

        const { id, title, color, count } = pending;
        if (pending.needsName) {
            try {
                await chrome.tabGroups.update(id, { title, color });
            } catch (error) {
                // The drag may outlast every retry. Keep the unnamed group undoable
                // without accepting an arbitrary blank group on a later sort.
                if (undo.unnamedId === undefined) {
                    undo.unnamedId = id;
                    await save();
                }
                throw error;
            }
            pending.needsName = false;
        }
        delete undo.unnamedId;
        await save();
        pending = null;
        return count;
    }
}

// Leave later arrivals alone. A tab may have closed, joined a split or been moved
// to a different group by the time the user asks to undo.
async function undoGrouping({ tabs, groups }, { additions, unnamedId }, released) {
    const addedTo = new Map();
    for (const entry of additions) {
        if (stillOurs(groups, entry, unnamedId)) {
            for (const id of entry.tabIds) addedTo.set(id, entry.id);
        }
    }
    const ids = tabs.filter(tab => !released.has(tab.id) && addedTo.get(tab.id) === (tab.groupId ?? -1) &&
        (tab.splitViewId ?? -1) === -1).map(tab => tab.id);
    if (ids.length) {
        await chrome.tabs.ungroup(ids);
        for (const id of ids) released.add(id);
    }
    return ids.length;
}

/**
 * Plans and makes the moves for a window, then checks the result. If the window changes under us
 * (a tab is opened or closed mid-sort, or the user grabs a tab), it stops and re-plans from the new state.
 * Returns how many tabs it moved, out of how many, and how long it took in milliseconds.
 */
async function rearrange(windowId, { makePlan, beforeFirstMove, regroup }) {
    const start = performance.now();
    let started = false;
    let moved = 0;
    let regrouped = 0;
    for (let attempt = 1; ; attempt++) {
        const changes = watchWindow(windowId); // from before it's read, so no change is missed
        try {
            const state = await readWindow(windowId);
            if (regroup) {
                checkWindow(changes);
                const count = await regroup(state);
                if (count) {
                    regrouped += count;
                    started = true;
                    // Chrome moved tabs and emitted groupId changes. Read fresh indices
                    // and membership before creating another group or planning any moves.
                    attempt = 0; // Successful groups don't spend the interruption retry budget.
                    continue;
                }
                regroup = null;
            }
            const { moves, order, movedTabs } = await makePlan(state);
            // A tab may have opened while we read the dates, even if the old window needed no moves.
            checkWindow(changes);
            const result = () => ({ moved, regrouped, total: state.tabs.length, ms: performance.now() - start });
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
        [chrome.tabs.onUpdated, (tabId, info, tab) => {
            if ('groupId' in info || 'pinned' in info || 'splitViewId' in info) note(tab.windowId);
        }],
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
