import assert from 'node:assert/strict';
import test from 'node:test';
import { planActivityGroups } from '../src/activities.js';

const tab = (id, title, props = {}) => ({
    id, title, url: 'https://example.test/', pinned: false, groupId: -1, splitViewId: -1, ...props,
});

test('conflicting evidence cannot turn a single clear match into a group', () => {
    assert.deepEqual(planActivityGroups([
        tab(1, 'Flights to Rome'),
        tab(2, 'Compare monitor prices'),
        tab(3, 'REST API reference'),
        tab(4, 'Flights to Rome — API documentation'),
        tab(5, 'Rome hotels | Price comparison'),
        tab(6, 'Monitor reviews', { url: 'https://github.com/example/reviews' }),
    ]), []);
});

test('only loose, settled web pages count toward the two-tab minimum', () => {
    const flight = (id, props) => tab(id, 'Flights from Madrid', props);
    assert.deepEqual(planActivityGroups([
        flight(1, { pinned: true }),
        flight(2, { groupId: 0 }),
        flight(3, { splitViewId: 0 }),
        flight(4, { splitViewId: 0 }),
        flight(5, { pendingUrl: 'https://elsewhere.test/' }),
        flight(6, { url: 'chrome://history/' }),
        flight(7, { url: 'chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa/page.html' }),
        flight(8, { url: 'file:///flights.html' }),
        flight(9, { url: 'not a URL' }),
        flight(10, { url: undefined }),
        flight(-1),
        flight(undefined),
        flight(11),
    ]), []);
});

test('one loose tab can join its existing activity without proposing any group members', () => {
    const groups = planActivityGroups([
        tab(1, 'Hotels in Oslo', { groupId: 12 }),
        tab(2, 'API documentation', { groupId: 17 }),
        tab(3, 'Flights to Oslo'),
        tab(4, 'Monitor buying guide'),
    ], { existing: new Set(['Travel', 'Development']) });
    assert.deepEqual(groups.map(({ title, tabIds }) => [title, tabIds]), [['Travel', [3]]]);
});

test('weak words, partial matches and URL keywords do not join otherwise eligible tabs', () => {
    assert.deepEqual(planActivityGroups([
        tab(1, 'Oslo hotels'),
        tab(2, 'Monitor buying guide'),
        tab(3, 'Developer documentation'),
        tab(4, 'Work - Maps'),
        tab(5, 'Flight Simulator'),
        tab(6, 'Hotel California — lyrics'),
        tab(7, 'Preflights to check before deployment'),
        tab(8, 'Activity Monitor'),
        tab(9, 'Quarterly review'),
        tab(10, 'Summer sale'),
        tab(11, 'Code - Docs'),
        tab(12, 'API referenceable objects'),
        tab(13, 'Home', { url: 'https://shop.test/monitor-review?search=flights+to+Oslo#api-reference' }),
        tab(14, 'My account', { url: 'https://www.amazon.com/' }),
        tab(15, 'Monitor best practices'),
        tab(16, 'Build a shopping cart in React'),
        tab(17, 'Q3 product review - Google Docs'),
        tab(18, 'Starship test flights explained'),
        tab(19, 'The best way to monitor servers'),
        tab(20, 'Azure Monitor vs Datadog'),
    ]), []);
});

test('specialist sites match real host boundaries, not lookalikes, credentials or paths', () => {
    const pages = [
        'https://gist.github.com/example/1',
        'https://notgithub.com/',
        'https://github.com.example.test/',
        'https://stackoverflow.com@example.test/',
        'https://example.test/developer.mozilla.org',
        'https://stackoverflow.com/questions/123',
    ].map((url, id) => tab(id, 'How does this work?', { url }));
    const [group] = planActivityGroups(pages);
    assert.equal(group.title, 'Development');
    assert.deepEqual(group.tabIds, [0, 5]);
});

test('each activity gets one fixed name and distinct Chrome color, with members in strip order', () => {
    const groups = planActivityGroups([
        tab(9, 'Cheap flights to Lisbon', { url: 'https://airline.test/' }),
        tab(8, 'Buy a 27-inch monitor', { url: 'https://store.test/' }),
        tab(5, 'Example / widgets', { url: 'https://github.com/example/widgets' }),
        tab(2, 'LISBON HOTELS', { url: 'http://rooms.test/', splitViewId: undefined }),
        tab(3, 'ACME 4K Monitor Review', { url: 'https://reviews.test/' }),
        tab(7, 'Widgets — API Reference', { url: 'https://widgets.test/' }),
        tab(1, 'Best monitors for photo editing', { url: 'https://comparisons.test/' }),
        tab(4, 'ACME 27-inch Monitor', { url: 'https://www.amazon.com/' }),
    ]);
    assert.equal(groups.length, 3);
    assert.deepEqual(Object.fromEntries(groups.map(({ title, tabIds }) => [title, tabIds])), {
        Travel: [9, 2],
        Shopping: [8, 3, 1, 4],
        Development: [5, 7],
    });
    const colors = ['grey', 'blue', 'red', 'yellow', 'green', 'pink', 'purple', 'cyan', 'orange'];
    assert.ok(groups.every(group => colors.includes(group.color)));
    assert.equal(new Set(groups.map(group => group.color)).size, 3);
});
