// Match intent in titles, never in URL paths, queries or fragments.
const TRAVEL_SEARCH = /\b(?:flights? (?:to|from)|(?:google|cheap|direct|nonstop) flights|hotels? (?:in|near)|\p{L}+ hotels)\b/iu;
const TRIP_PLANNING = /\b(?:(?:flight|hotel) (?:booking|deals?|reservations?)|car rentals?|travel guides?)\b/i;

const SHOPPING = /\b(?:buying guide|price comparison|compare prices)\b/i;
const PRODUCT = /\b(?:monitors?|laptops?|headphones?)\b/i;
const STOREFRONT = /^(?:www\.)?(?:amazon\.com|bestbuy\.com)$/;
const STORE_ACTION = /\b(?:shopping cart|add to cart|product reviews?)\b/i;
const BEFORE_PRODUCT = /\b(?:buy|shop|compare)\b|\bbest\s+$/i;
const AFTER_PRODUCT = /^\s+(?:deals?|prices?|reviews?|comparison|vs|on sale)\b/i;

const TECH_REFERENCE = /\b(?:api|developer|javascript|typescript|python) (?:reference|docs|documentation)\b/i;
const DEVELOPMENT = /\b(?:pull requests?|code review|mdn web docs|stack overflow)\b/i;
const DEVELOPER_SITE = /(?:^|\.)(?:github\.com|stackoverflow\.com|developer\.mozilla\.org)$/;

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
    if (tab.pinned || tab.pendingUrl || !tab.url || !Number.isInteger(tab.id) || tab.id < 0) return null;
    if ((tab.groupId ?? -1) !== -1 || (tab.splitViewId ?? -1) !== -1) return null;
    try {
        const { protocol, hostname } = new URL(tab.url);
        return protocol === 'http:' || protocol === 'https:' ? hostname : null;
    } catch {
        return null;
    }
}

/** Plans loose tabs in strip order. A known activity group can take even one new member. */
export function planActivityGroups(tabs, { existing, placed } = {}) {
    const travel = { title: 'Travel', color: 'blue', tabIds: [] };
    const shopping = { title: 'Shopping', color: 'green', tabIds: [] };
    const development = { title: 'Development', color: 'purple', tabIds: [] };

    for (const tab of tabs) {
        // A previously placed tab that's loose again was taken out by the user.
        if (placed?.has(tab.id)) continue;
        const host = eligibleHost(tab);
        if (!host) continue;
        const title = tab.title || '';
        const isTravel = TRAVEL_SEARCH.test(title) || TRIP_PLANNING.test(title);
        const isShopping = shoppingIntent(title, host);
        const isDevelopment = DEVELOPER_SITE.test(host) || TECH_REFERENCE.test(title) || DEVELOPMENT.test(title);

        // Never resolve conflicting signals by rule order.
        if (isTravel + isShopping + isDevelopment !== 1) continue;
        if (isTravel) travel.tabIds.push(tab.id);
        else if (isShopping) shopping.tabIds.push(tab.id);
        else development.tabIds.push(tab.id);
    }

    return [travel, shopping, development].filter(({ title, tabIds }) =>
        tabIds.length >= 2 || (tabIds.length === 1 && existing?.has(title)));
}
