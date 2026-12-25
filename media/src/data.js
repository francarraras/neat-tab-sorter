// Fictional pages, real plans. The demo and the first two stills show the same window.
import { DEFAULT_SETTINGS } from '../../src/settings.js';
import { planRestore, planSort } from '../../src/sort.js';

export const GROUPS = {
    1: { id: 1, title: 'Work', color: '#1967d2' },
    2: { id: 2, title: '2. Trip', color: '#188038' },
    3: { id: 3, title: '10. Later', color: '#a142f4' },
};

let nextId = 1;
const tab = (title, url, letter, color, extra = {}) => ({
    id: nextId++, title, url, fav: [color, letter], pinned: false, groupId: -1, splitViewId: -1, ...extra,
});

export const TABS = {
    mail: tab('Mail', 'https://mail.example/', 'M', '#d93025', { pinned: true }),
    issue19: tab('Issue #19', 'https://tracker.example/issues/19', '#', '#24292f'),
    issue2: tab('Issue #2', 'https://tracker.example/issues/2', '#', '#24292f'),
    chat: tab('Team chat', 'https://chat.example/', 'C', '#8430ce'),
    news: tab('News', 'https://news.example/today', 'N', '#5f6368'),
    report: tab('Report', 'https://docs.example/report', 'R', '#188038', { groupId: 1 }),
    plan: tab('Plan', 'https://docs.example/plan', 'P', '#0b57d0', { groupId: 1 }),
    hotels: tab('Hotels', 'https://hotels.example/lisbon', 'H', '#e8710a', { groupId: 2 }),
    flights: tab('Flights', 'https://flights.example/lisbon', 'F', '#1967d2', { groupId: 2 }),
    recipes: tab('Recipes', 'https://recipes.example/pasta', 'P', '#c5221f', { groupId: 3 }),
    movies: tab('Movies', 'https://movies.example/', 'M', '#9334e6', { groupId: 3 }),
};

const keyOf = new Map(Object.entries(TABS).map(([key, value]) => [value.id, key]));

const tabsFor = keys => keys.map(key => TABS[key]);
const forDisplay = ({ order, movedTabs }) => ({ order: order.map(id => keyOf.get(id)), movedTabs });
const byTitle = keys => forDisplay(planSort(tabsFor(keys), Object.values(GROUPS), { ...DEFAULT_SETTINGS, sortBy: 'title' }));

// Same tabs, pins and native groups throughout. Undo starts from the actual sorted result.
export const DEMO_MESSY = ['mail', 'chat', 'issue19', 'issue2', 'plan', 'report'];
export const DEMO_SORT = byTitle(DEMO_MESSY);
export const DEMO_UNDO = forDisplay(planRestore(tabsFor(DEMO_SORT.order), DEMO_MESSY.map(key => TABS[key].id)));

export const GROUPS_MESSY = ['mail', 'recipes', 'movies', 'news', 'hotels', 'flights'];
export const GROUPS_SORTED = byTitle(GROUPS_MESSY).order;
