import assert from 'node:assert/strict';
import test from 'node:test';
import { activityClassifier, planActivityGroups } from '../src/activities.js';
import { makeCategory } from '../src/custom.js';

const tab = (id, title, host = 'notes.test', props) => ({ id, title, url: `https://${host}/`, ...props });
const rules = [
    makeCategory('Fieldwork', 'north ridge, station.test, C++', []),
    makeCategory('Expedition', 'crête sud, trail.test', []),
];
const plan = (tabs, options) => planActivityGroups(tabs, { customCategories: rules, ...options })
    .map(({ title, tabIds }) => [title, tabIds]);

test('an explicit name beats built-ins and topics; another rule matching the same tab keeps it loose', () => {
    assert.deepEqual(plan([
        tab(1, 'North Ridge — API docs', 'github.com'),
        tab(2, 'The NORTH-RIDGE survey', 'archive.test'),
        tab(3, 'Flights to Quito', 'data.station.test'),
        tab(4, 'From north ridge to crête sud', 'station.test'),
        tab(5, 'Cre\u0302te sud — cartes'),
        tab(6, 'Satellite images', 'trail.test'),
        tab(7, 'C++ build: north ridge', 'station.test'),
        tab(8, 'Using C++ for sensors'),
        tab(9, 'Using C for sensors'),
    ]), [['Fieldwork', [1, 2, 3, 7, 8]], ['Expedition', [5, 6]]]);
});

test('a site rule checks the host; phrases match words, not embedded links, paths or partial words', () => {
    assert.deepEqual(plan([
        tab(1, 'Notebook', 'www.station.test'), tab(2, 'Bulletin', 'station.test'),
        tab(3, 'Weather', 'notstation.test'), tab(4, 'North ridges', 'station.test.example'),
        tab(5, 'Links: https://unknown.test/north-ridge', 'station.test@other.test'),
        tab(6, 'station.test', 'elsewhere.test/path/north-ridge?station.test#north-ridge'),
    ]), [['Fieldwork', [1, 2]]]);
});

test('quoting a dotted title matches the framework, while a domain only matches actual sites', () => {
    const customCategories = [makeCategory('Frontend', '"Next.js", framework.test', [])];
    assert.deepEqual(plan([
        tab(1, 'Next.js by Vercel'), tab(2, 'Page', 'docs.framework.test'),
        tab(3, 'Read about framework.test'), tab(4, 'Archive', 'next.js'),
    ], { customCategories }), [['Frontend', [1, 2]]]);
});

test('personal rules respect protected tabs, manual removal and the two-tab start, then allow a single addition', () => {
    const tabs = [
        tab(1, 'One', 'station.test', { pinned: true }), tab(2, 'Two', 'station.test', { splitViewId: 0 }),
        tab(3, 'Three', 'station.test', { groupId: 81 }), tab(4, 'Four', 'station.test'),
        tab(5, 'Five', 'station.test', { pendingUrl: 'https://other.test' }), tab(6, 'Six', 'station.test'),
    ];
    const placed = new Map([[4, 25]]);
    const groups = [{ id: 81, title: 'Fieldwork', color: 'red' }];
    assert.deepEqual(plan(tabs, { placed, groups }), []);
    assert.deepEqual(plan(tabs, { placed, groups, existing: groups }), [['Fieldwork', [6]]]);
});

test('during a busy sort a navigation or pending page cannot reuse a stale category', () => {
    const classify = activityClassifier(rules);
    const first = tab(1, 'Notes', 'station.test');
    const second = tab(2, 'More notes', 'station.test');
    const third = tab(3, 'Details', 'trail.test');
    assert.deepEqual(plan([first, second, third], { classify }), [['Fieldwork', [1, 2]]]);
    second.pendingUrl = 'https://trail.test/';
    assert.deepEqual(plan([first, second, third], { classify }), []);
    second.url = second.pendingUrl;
    delete second.pendingUrl;
    assert.deepEqual(plan([first, second, third], { classify }), [['Expedition', [2, 3]]]);
    second.title = 'North Ridge';
    assert.deepEqual(plan([first, second, third], { classify }), []);
});

test('custom names cannot shadow built-ins, numbered topics or another category, and a pasted URL stays out of rules', () => {
    for (const title of [' ', 'tRaVel', ' AI   research ', 'Topic 23', 'Fieldwork', 'x'.repeat(49)]) {
        assert.throws(() => makeCategory(title, 'station.test', rules), /name|category/i);
    }
    for (const terms of [' , ', '**', 'north ridge, https://private.test/search?q=something', 'private.test/path']) {
        assert.throws(() => makeCategory('Maps', terms, rules), /phrase|domain|site/i);
    }
});
