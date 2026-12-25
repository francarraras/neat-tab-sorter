// Goes through every layout and order of small windows, and interrupts sorts at every step by
// opening or closing a tab, to check that no tab ends up in the wrong group and the sort finishes.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_SETTINGS } from '../src/settings.js';
import { planRestore, planSort } from '../src/sort.js';
import { TabStrip } from './tab-strip.js';

const WINDOW_ID = 1;
const MAX_TABS = 4;
const NEW_TAB = { id: 99, url: 'https://aa.com/', title: 'aa' };

globalThis.setTimeout = callback => { queueMicrotask(callback); }; // waits take no real time

// ---------------------------------------------------------------------------------------------
// A fake chrome.* API for one window

const listeners = new Map();
const event = name => {
    listeners.set(name, new Set());
    return { addListener: listener => listeners.get(name).add(listener), removeListener: listener => listeners.get(name).delete(listener) };
};
const fire = (name, ...args) => listeners.get(name).forEach(listener => listener(...args));

let strip;
let meta;
let groups;
let hooks; // { afterRead, beforeMove, afterMove }, called with how many moves were made
let moveCount;
const session = {};
const readTabs = () => strip.tabs.map((tab, index) => ({ ...meta.get(tab.id), ...tab, index, windowId: WINDOW_ID }));
const move = async make => {
    hooks.beforeMove?.(moveCount);
    make();
    moveCount++;
    hooks.afterMove?.(moveCount);
};

globalThis.chrome = {
    storage: {
        sync: { get: async defaults => ({ ...defaults }) },
        local: { get: async () => ({ allowSorting: true }) },
        session: {
            get: async key => ({ [key]: session[key] }),
            set: async items => { Object.assign(session, items); },
            remove: async key => { delete session[key]; },
        },
    },
    tabs: {
        onCreated: event('onCreated'),
        onRemoved: event('onRemoved'),
        onAttached: event('onAttached'),
        onDetached: event('onDetached'),
        onUpdated: event('onUpdated'),
        query: async () => readTabs(),
        move: (tabIds, { index }) => move(() => strip.moveTabs([].concat(tabIds), index)),
        group: async ({ groupId, tabIds }) => strip.setGroup(tabIds, groupId),
        ungroup: async tabId => strip.setGroup(tabId, -1),
    },
    tabGroups: {
        query: async () => {
            hooks.afterRead?.(moveCount);
            return groups;
        },
        move: (groupId, { index }) => move(() => strip.moveGroup(groupId, index)),
    },
};
const { sortWindow, undoSort } = await import('../src/engine.js');

function open(tabs, tabGroups, newHooks = {}) {
    strip = new TabStrip(tabs);
    meta = new Map([...tabs, NEW_TAB].map(tab => [tab.id, tab]));
    groups = tabGroups;
    hooks = newHooks;
    moveCount = 0;
}

// ---------------------------------------------------------------------------------------------
// Small windows

/** Every way to fill `size` tabs with single tabs, split views and tab groups. */
function* itemLists(size) {
    if (size === 0) yield [];
    for (let n = 1; n <= size; n++) {
        for (const rest of itemLists(size - n)) {
            if (n === 1) yield [{ size: 1 }, ...rest];
            if (n === 2) yield [{ size: 2, split: 0 }, ...rest];
            yield [{ size: n, group: true }, ...rest];
            if (n > 2) for (const split of [0, n - 2]) yield [{ size: n, group: true, split }, ...rest];
        }
    }
}

function* permutations(list) {
    if (!list.length) yield [];
    for (const [i, first] of list.entries()) {
        for (const rest of permutations(list.toSpliced(i, 1))) yield [first, ...rest];
    }
}

function* smallWindows() {
    for (let size = 1; size <= MAX_TABS; size++) {
        for (let pinned = 0; pinned <= Math.min(size, 2); pinned++) {
            for (const items of itemLists(size - pinned)) {
                for (const names of permutations([...'bcde'].slice(0, size))) yield buildWindow(pinned, items, names);
            }
        }
    }
}

function buildWindow(pinned, items, names) {
    const tabs = [];
    const tabGroups = [];
    const add = props => {
        const name = names[tabs.length];
        tabs.push({ id: tabs.length + 1, url: `https://${name}.com/`, title: name, pinned: false, groupId: -1, splitViewId: -1, ...props });
    };
    for (let i = 0; i < pinned; i++) add({ pinned: true });
    items.forEach(({ size, group, split }, index) => {
        const groupId = group ? 100 + index : -1;
        if (group) tabGroups.push({ id: groupId, title: `Group ${9 - index}` }); // in reverse order by name
        for (let i = 0; i < size; i++) add({ groupId, splitViewId: i === split || i === split + 1 ? 1 + index : -1 });
    });
    return { tabs, groups: tabGroups };
}

const describe = tabs => tabs
    .map(tab => `${tab.pinned ? '^' : ''}${tab.title}${tab.groupId === -1 ? '' : `(${tab.groupId})`}${tab.splitViewId === -1 ? '' : `|${tab.splitViewId}`}`)
    .join(' ');

// ---------------------------------------------------------------------------------------------
// Interruptions

function openTab(index, groupId) {
    strip.tabs.splice(index, 0, { id: NEW_TAB.id, pinned: false, groupId, splitViewId: -1 });
    fire('onCreated', { ...NEW_TAB, windowId: WINDOW_ID });
}

function closeTab(id) {
    const [closed] = strip.tabs.splice(strip.tabs.findIndex(tab => tab.id === id), 1);
    // Chrome turns the other half of a split view back into a normal tab.
    if (closed.splitViewId !== -1) for (const tab of strip.tabs) if (tab.splitViewId === closed.splitViewId) tab.splitViewId = -1;
    fire('onRemoved', id, { windowId: WINDOW_ID });
}

function* interruptions(tabs) {
    yield ['a new tab', () => openTab(strip.tabs.length, -1)];
    for (const { id, title, pinned, splitViewId } of tabs) {
        yield [`closing ${title}`, () => closeTab(id)];
        if (pinned || splitViewId !== -1) continue;
        yield [`a link opened from ${title}`, () => { // next to it, and in its group
            const index = strip.tabs.findIndex(tab => tab.id === id);
            openTab(index + 1, strip.tabs[index].groupId);
        }];
    }
}

const TIMINGS = {
    // The extension hears about the change before it makes its next move...
    'between moves': (step, interrupt) => ({
        afterRead: made => { if (step === 0 && made === 0) interrupt(); },
        afterMove: made => { if (made === step) interrupt(); },
    }),
    // ...or its next move is already on its way.
    'with a move on its way': (step, interrupt) => ({ beforeMove: made => { if (made === step) interrupt(); } }),
};

for (const [timing, hooksFor] of Object.entries(TIMINGS)) {
    test(`interrupted sorts keep tab groups intact and finish: ${timing}`, async () => {
        let runs = 0;
        for (const { tabs, groups: tabGroups } of smallWindows()) {
            const steps = planSort(tabs, tabGroups, DEFAULT_SETTINGS).moves.length;
            for (let step = 0; step < steps; step++) {
                for (const [name, act] of interruptions(tabs)) {
                    let interrupted = false;
                    open(tabs, tabGroups, hooksFor(step, () => {
                        if (interrupted) return;
                        interrupted = true;
                        act();
                    }));
                    await sortWindow(WINDOW_ID);
                    runs++;

                    const context = `${describe(tabs)}, ${name} at step ${step + 1} of ${steps}`;
                    assert.ok(interrupted, context);
                    checkGroups(tabs, context);
                    const after = readTabs();
                    const hasSplits = after.some(tab => tab.splitViewId !== -1);
                    if (!hasSplits) assert.equal(planSort(after, tabGroups, DEFAULT_SETTINGS).moves.length, 0, `${context}: not sorted`);
                    if (timing === 'between moves') assert.deepEqual(strip.events, [], context);
                    await undoSort(WINDOW_ID);
                    checkGroups(tabs, `${context}, then undo`);
                }
            }
        }
        assert.ok(runs > 10_000, `only ${runs} runs`);
        for (const [name, set] of listeners) assert.equal(set.size, 0, `${name} listeners are removed`);
    });
}

function checkGroups(before, context) {
    const groupOf = new Map(before.map(tab => [tab.id, tab.groupId]));
    for (const { id, groupId } of strip.tabs) if (groupOf.has(id)) assert.equal(groupId, groupOf.get(id), `${context}: tab ${id} changed group`);
}

test('every small window: sorting is safe, repeatable and undoable', () => {
    for (const { tabs, groups: tabGroups } of smallWindows()) {
        for (const sortBy of ['url', 'custom']) {
            for (const sortPinnedTabs of [false, true]) {
                const settings = { ...DEFAULT_SETTINGS, sortBy, sortPinnedTabs };
                const context = `${describe(tabs)}, by ${sortBy}`;
                const byId = new Map(tabs.map(tab => [tab.id, tab]));
                const sorted = new TabStrip(tabs);
                sorted.apply(planSort(tabs, tabGroups, settings).moves);
                assert.deepEqual(sorted.events, [], context);
                const after = sorted.ids.map(id => byId.get(id));
                assert.equal(planSort(after, tabGroups, settings).moves.length, 0, `${context}: sorting again moved tabs`);
                const restored = new TabStrip(after);
                restored.apply(planRestore(after, tabs.map(tab => tab.id)).moves);
                assert.deepEqual(restored.events, [], context);
                assert.deepEqual(restored.ids, tabs.map(tab => tab.id), `${context}: undo`);
            }
        }
    }
});
