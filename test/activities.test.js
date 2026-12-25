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
    ], { existing: [{ id: 12, title: 'Travel' }, { id: 17, title: 'Development' }] });
    assert.deepEqual(groups.map(({ title, tabIds }) => [title, tabIds]), [['Travel', [3]]]);
});

test('a named project beats Development; a comparison is not a bridge between projects', () => {
    const groups = planActivityGroups([
        tab(1, 'Atlas API documentation', { url: 'https://docs.test/' }),
        tab(2, 'Comet API documentation', { url: 'https://docs.test/' }),
        tab(3, 'Fix login · Issue #42 · team/atlas', { url: 'https://github.com/team/atlas' }),
        tab(4, 'Fix login · Issue #51 · team/comet', { url: 'https://github.com/team/comet' }),
        tab(5, 'Using ATLAS offline', { url: 'https://forum.test/' }),
        tab(6, 'Comet alternatives', { url: 'https://forum.test/' }),
        tab(7, 'Atlas vs Comet — pull request', { url: 'https://github.com/team/comparison' }),
        tab(8, 'Pull request', { url: 'https://github.com/team/unrelated' }),
    ]);
    assert.deepEqual(groups.map(group => group.tabIds), [[1, 3, 5], [2, 4, 6]]);
});

test('related phrases work outside the predefined activities without merging on a shared word', () => {
    const groups = planActivityGroups([
        tab(1, 'Coral reef restoration', { url: 'https://journals.test/' }),
        tab(2, 'Coral bleaching explained', { url: 'https://journals.test/' }),
        tab(3, 'Roth IRA contributions', { url: 'https://bank.test/' }),
        tab(4, 'Coral-reef biodiversity', { url: 'https://museum.test/' }),
        tab(5, 'Coral bleaching trends', { url: 'https://museum.test/' }),
        tab(6, 'How to open a ROTH ira', { url: 'https://money.test/' }),
        tab(7, 'The Silent Sea — trailer', { url: 'https://stream.test/' }),
        tab(8, 'Silent Sea soundtrack', { url: 'https://music.test/' }),
    ]);
    assert.deepEqual(groups.map(group => group.tabIds), [[1, 4], [2, 5], [3, 6], [7, 8]]);
});

test('weak overlap, site boilerplate and ineligible tabs cannot establish a topic', () => {
    const other = { url: 'https://other.test/' };
    assert.deepEqual(planActivityGroups([
        tab(1, 'Getting started — Help Center'),
        tab(2, 'Getting started — Help Center', other),
        tab(3, 'Arctic ice observations'),
        tab(4, 'Arctic ice survey', { url: 'https://www.example.test/' }),
        tab(5, 'Arctic ice', { ...other, pinned: true }),
        tab(6, 'Arctic ice', { ...other, splitViewId: 0 }),
        tab(7, 'Arctic ice', { ...other, groupId: 4 }),
        tab(8, 'Arctic ice', { ...other, pendingUrl: 'https://new.test/' }),
        tab(9, 'Arctic ice', other),
        tab(10, 'Northern forests', { url: 'https://site.test/arctic-ice' }),
        tab(11, 'Northern lights', { url: 'https://news.test/?q=arctic+ice' }),
    ], { placed: new Map([[9, 42]]) }), []);
});

test('one navigated group member cannot pull a new tab into an unrelated topic', () => {
    const group = { id: 13, title: 'Topic 1', color: 'cyan' };
    assert.deepEqual(planActivityGroups([
        tab(1, 'Ocean tides', { groupId: 13 }),
        tab(2, 'Solar storm forecast', { groupId: 13, url: 'https://weather.test/' }),
        tab(3, 'Solar storm images', { url: 'https://observatory.test/' }),
        tab(4, 'Solar storm data', { groupId: 13, url: 'https://manual.test/' }),
    ], { existing: [group], groups: [group], placed: new Map([[1, 13], [2, 13], [4, 27]]) }), []);
});

test('a matching title with no corroboration from another site stays loose', () => {
    assert.deepEqual(planActivityGroups([
        tab(1, 'Quantum optics workshop'),
        tab(2, 'Quantum optics course'),
        tab(3, 'Reading list', { url: 'https://elsewhere.test/' }),
    ]), []);
});

test('shared tooling cannot swallow two distinct projects, even with a matching comparison', () => {
    const pages = [
        'Atlas Router for JavaScript', 'JavaScript routing with Atlas Router',
        'Comet Charts for JavaScript', 'JavaScript graphs with Comet Charts',
        'Atlas Router vs Comet Charts',
    ].map((title, id) => tab(id, title, { url: `https://site${id}.test/` }));
    assert.deepEqual(planActivityGroups(pages).map(group => group.tabIds), [[0, 1], [2, 3]]);
});

test('a project can take a whole subtask without starting a duplicate group', () => {
    const group = { id: 13, title: 'Topic 1', color: 'cyan' };
    const tabs = [
        tab(1, 'team/atlas', { url: 'https://github.com/', groupId: 13 }),
        tab(2, 'Atlas API documentation', { groupId: 13 }),
        tab(3, 'Atlas migration checklist', { url: 'https://tasks.test/' }),
        tab(4, 'Atlas migration problems', { url: 'https://forum.test/' }),
    ];
    const options = { existing: [group], groups: [group], placed: new Map([[1, 13], [2, 13]]) };
    assert.deepEqual(planActivityGroups(tabs, options).map(({ title, tabIds }) => [title, tabIds]), [['Topic 1', [3, 4]]]);
    // A lone remaining member cannot vouch for a join or suppress a clear activity.
    const fallback = [tabs[0], tab(5, 'Atlas API documentation'), tab(6, 'Comet API documentation')];
    assert.deepEqual(planActivityGroups(fallback, options).map(({ title, tabIds }) => [title, tabIds]), [['Development', [5, 6]]]);
});

test('a comparison cannot supply the deciding vote for a weak name', () => {
    const pages = ['Mercury retrograde', 'Mercury poisoning', 'Mercury probe sees solar storm', 'Solar storm forecast']
        .map((title, id) => tab(id, title, { url: `https://site${id}.test/` }));
    assert.deepEqual(planActivityGroups(pages), []);
});

test('boilerplate, an incidental name and two subdomains are not independent matches', () => {
    const pages = [
        'apple/swift', 'Taylor Swift tour dates', 'Project manager salary', 'Best password manager',
        'How to get rid of ants', 'How to get rid of hiccups', 'Privacy Policy', 'Privacy Policy',
        'Just a moment...', 'Just a moment...', 'Just a moment...', 'Comment faire du ski', 'Comment faire du vélo',
    ].map((title, id) => tab(id, title, { url: `https://site${id}.test/` }));
    pages.push(tab(20, 'Payroll – Acme Intranet', { url: 'https://hr.acme.test/' }),
        tab(21, 'Atlas roadmap – Acme Intranet', { url: 'https://wiki.acme.test/' }));
    assert.deepEqual(planActivityGroups(pages), []);
});

test('repeated access, sign-in, error and challenge screens are not cross-site topics', () => {
    for (const title of [
        'Access Denied', 'Permission required', 'You need permission', 'Iniciar sesión', 'Acceso denegado',
        'Accès refusé', 'Connectez-vous à votre compte', 'Entrar na sua conta', 'Accedi al tuo account',
        'Zugriff verweigert', '502 Bad Gateway', 'Internal Server Error', 'Something went wrong', 'Network Error',
        'Security Check', 'Please verify you are human', 'Attention Required! | Cloudflare',
        '504 Gateway Time-out', 'Access to this page has been denied', 'Vendor Security Checkpoint', 'Seite nicht gefunden',
    ]) {
        assert.deepEqual(planActivityGroups([
            tab(1, title), tab(2, title, { url: 'https://other.test/' }),
        ]), [], title);
    }
});

test('different prompts cannot turn a common heading into a name or displace Social', () => {
    const plans = planActivityGroups([
        tab(1, 'Access denied — News', { url: 'https://x.com/' }),
        tab(2, 'Access restricted', { url: 'https://x.com/' }),
        tab(3, 'Access blocked'),
    ]);
    assert.deepEqual(plans.map(({ title, tabIds }) => [title, tabIds]), [['Social', [1, 2]]]);
});

test('screen wording does not connect separate projects or rule out substantive articles', () => {
    const pages = [
        'Atlas Router — Iniciar sesión', 'Atlas Router — API documentation',
        'Comet Charts — Iniciar sesión', 'Comet Charts — API documentation',
        'Sign-in and browser security', 'Browser security for sign-in pages',
        'Access control', 'Access control',
        'Project Gateway', 'team/gateway',
    ].map((title, id) => tab(id, title, { url: `https://site${id}.test/` }));
    assert.deepEqual(planActivityGroups(pages).map(group => group.tabIds), [[0, 1], [2, 3], [4, 5], [6, 7], [8, 9]]);
});

test('a two-word destination is still Travel, not a new topic', () => {
    const plans = planActivityGroups([
        tab(1, 'Flights to Las Vegas', { url: 'https://airline.co.uk/' }),
        tab(2, 'Hotels in Las Vegas', { url: 'https://rooms.co.uk/' }),
    ]);
    assert.deepEqual(plans.map(({ title, tabIds }) => [title, tabIds]), [['Travel', [1, 2]]]);
});

test('a cross-site topic and a clear activity take precedence over Social', () => {
    const plans = planActivityGroups([
        tab(1, 'Coral reef restoration', { url: 'https://x.com/' }),
        tab(2, 'Coral reef monitoring', { url: 'https://www.reddit.com/' }),
        tab(3, 'Flights to Madrid', { url: 'https://x.com/' }),
        tab(4, 'Hotels in Madrid', { url: 'https://rooms.test/' }),
        tab(5, 'Home / X', { url: 'https://x.com/home' }),
        tab(6, 'A walk in the park', { url: 'https://x.com/park/status/11' }),
        tab(7, 'Coral reef vs solar storm', { url: 'https://x.com/' }),
        tab(8, 'Solar storm forecast', { url: 'https://space.test/' }),
        tab(9, 'Solar storm images', { url: 'https://science.test/' }),
    ]);
    assert.deepEqual(Object.fromEntries(plans.map(({ title, tabIds }) => [title, tabIds])), {
        'Topic 1': [1, 2], 'Topic 2': [8, 9], Travel: [3, 4], Social: [5, 6],
    });
});

test('an existing Social group accepts one loose tab but not a manual removal or lookalike', () => {
    const existing = [{ id: 4, title: 'Social', color: 'pink' }];
    const pages = [
        'https://x.com/', 'https://mobile.twitter.com/', 'https://x.com.example.test/',
        'https://x.com@example.test/', 'https://notx.com/', 'https://example.test/x.com',
    ].map((url, id) => tab(id, 'Home / X', { url }));
    const placed = new Map([[0, 4]]);
    assert.deepEqual(planActivityGroups(pages, { placed }), []);
    assert.deepEqual(planActivityGroups(pages, { placed, existing }).map(group => group.tabIds), [[1]]);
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
