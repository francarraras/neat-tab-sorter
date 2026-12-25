import { planTopics, topicSite } from './topics.js';

// Match intent in titles, never in URL paths, queries or fragments.
const TRAVEL_SEARCH = /\b(?:flights? (?:to|from)|(?:google|cheap|direct|nonstop) flights|hotels? (?:in|near)|\p{L}+ hotels)\b/iu;
const TRIP_PLANNING = /\b(?:(?:flight|hotel) (?:booking|deals?|reservations?)|car rentals?|travel guides?)\b/i;

const SHOPPING = /\b(?:buying guide|price comparison|compare prices)\b/i;
const PRODUCT = /\b(?:monitors?|laptops?|headphones?)\b/i;
const STOREFRONT = /^(?:www\.)?(?:amazon\.com|bestbuy\.com)$/;
const STORE_ACTION = /\b(?:shopping cart|add to cart|product reviews?)\b/i;
const BEFORE_PRODUCT = /\b(?:buy|shop|compare)\b|\bbest\s+$/i;
const AFTER_PRODUCT = /^\s+(?:deals?|prices?|reviews?|comparison|on sale)\b/i;

const TECH_REFERENCE = /\b(?:api|developer|javascript|typescript|python) (?:reference|docs|documentation)\b/i;
const DEVELOPMENT = /\b(?:pull requests?|code review|mdn web docs|stack overflow)\b/i;
const DEVELOPER_SITE = /(?:^|\.)(?:github\.com|stackoverflow\.com|developer\.mozilla\.org)$/;

// Match the actual social apps, not arbitrary subdomains, links or mentions in a title.
const SOCIAL_SITES = new Set([
    'x.com', 'twitter.com', 'mobile.twitter.com', 'bsky.app', 'threads.net', 'threads.com',
    'reddit.com', 'old.reddit.com', 'facebook.com', 'm.facebook.com', 'instagram.com', 'linkedin.com',
]);

function shoppingIntent(title, host) {
    if (SHOPPING.test(title)) return true;
    const product = PRODUCT.exec(title);
    if (STOREFRONT.test(host) && (product || STORE_ACTION.test(title))) return true;
    if (!product) return false;
    // "Best monitors" and "monitor reviews", not "monitor best practices".
    return BEFORE_PRODUCT.test(title.slice(0, product.index)) ||
        AFTER_PRODUCT.test(title.slice(product.index + product[0].length));
}

function eligibleHost(tab) {
    if (tab.pendingUrl || !tab.url || !Number.isInteger(tab.id) || tab.id < 0) return null;
    try {
        const { protocol, hostname } = new URL(tab.url);
        return protocol === 'http:' || protocol === 'https:' ? hostname : null;
    } catch {
        return null;
    }
}

/** Plans loose tabs in strip order. A known activity group can take even one new member. */
export function planActivityGroups(tabs, { existing = [], placed, groups = [], counts } = {}) {
    const travel = { title: 'Travel', color: 'blue', tabIds: [] };
    const shopping = { title: 'Shopping', color: 'green', tabIds: [] };
    const development = { title: 'Development', color: 'purple', tabIds: [] };
    const social = { title: 'Social', color: 'pink', tabIds: [] };
    const managed = new Map(existing.filter(group => group.title.startsWith('Topic ')).map(group => [group.id, group]));
    const pages = [];
    let available = 0;
    let protectedTabs = 0;

    for (const tab of tabs) {
        if (tab.pinned || (tab.splitViewId ?? -1) !== -1) {
            protectedTabs++;
            continue;
        }
        // Only Neat's own topic members can supply context. A previously placed
        // tab that's loose again was taken out by the user.
        const owner = managed.get(tab.groupId);
        if ((tab.groupId ?? -1) !== -1 || placed?.has(tab.id)) {
            protectedTabs++;
            if (!owner || placed?.get(tab.id) !== owner.id) continue;
        }
        const host = eligibleHost(tab)?.replace(/^www\./, '');
        if (!host) continue;
        if (!owner) available++;
        const title = tab.title || '';
        const isTravel = TRAVEL_SEARCH.test(title) || TRIP_PLANNING.test(title);
        const isShopping = shoppingIntent(title, host);
        const isDevelopment = DEVELOPER_SITE.test(host) || TECH_REFERENCE.test(title) || DEVELOPMENT.test(title);

        // Never resolve conflicting signals by rule order.
        if (isTravel + isShopping + isDevelopment > 1) continue;
        // A social site is a fallback, not a reason to discard a clearer match.
        let activity = null;
        if (isTravel) activity = travel;
        else if (isShopping) activity = shopping;
        else if (isDevelopment) activity = development;
        else if (SOCIAL_SITES.has(host)) activity = social;
        pages.push({ id: tab.id, title, site: topicSite(host), owner, activity });
    }

    // Each pass sees the new strip. The final one describes what's left to group.
    if (counts) {
        counts.available = available;
        counts.protectedTabs = protectedTabs;
    }
    const plans = planTopics(pages, groups);
    for (const page of pages) {
        if (!page.owner && !page.claimed) page.activity?.tabIds.push(page.id);
    }
    for (const activity of [travel, shopping, development, social]) {
        const count = activity.tabIds.length;
        if (count >= 2 || (count === 1 && existing.some(group => group.title === activity.title))) plans.push(activity);
    }
    return plans;
}
