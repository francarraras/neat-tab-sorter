import { matchCategory } from './categories.js';
import { customMatcher } from './custom.js';
import { planTopics, topicSite } from './topics.js';

function eligibleHost(tab) {
    if (!tab.url || !Number.isInteger(tab.id) || tab.id < 0) return null;
    try {
        const { protocol, hostname } = new URL(tab.url);
        return protocol === 'http:' || protocol === 'https:' ? hostname : null;
    } catch {
        return null;
    }
}

// Keep one classifier for a sort. Chrome changes the strip after each new
// group, but the same page rarely needs to be classified a second time.
export function activityClassifier(customCategories = []) {
    const custom = customCategories.length ? customMatcher(customCategories) : null;
    const cache = new Map();
    return tab => {
        if (tab.pendingUrl) return null;
        const title = tab.title || '';
        const previous = cache.get(tab.id);
        if (previous && previous.url === tab.url && previous.title === title) return previous;
        const host = eligibleHost(tab)?.replace(/^www\.(?=.+\.)/, '');
        if (!host) return null;
        // Untitled pages may display the address itself. Don't treat its
        // path or query as title evidence for either kind of category.
        const heading = title.normalize('NFKC').replace(/\b(?:https?:\/\/|www\.)\S+/gi, ' ');
        const rule = custom?.(heading, host);
        const activity = rule === undefined ? matchCategory(heading, host) : rule;
        const match = { title, heading, url: tab.url, host, activity };
        cache.set(tab.id, match);
        return match;
    };
}

/** Plans loose tabs in strip order. A known activity group can take even one new member. */
export function planActivityGroups(tabs, {
    existing = [], placed, groups = [], counts, customCategories, classify = activityClassifier(customCategories),
} = {}) {
    const managed = new Map(existing.filter(group => /^Topic \d+$/.test(group.title)).map(group => [group.id, group]));
    const pages = [];
    const categories = new Map();
    let available = 0;
    let protectedTabs = 0;

    function add({ title, color }, id) {
        let group = categories.get(title);
        if (!group) {
            group = { title, color, tabIds: [] };
            categories.set(title, group);
        }
        group.tabIds.push(id);
    }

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
        const match = classify(tab);
        if (!match) continue;
        if (!owner) available++;
        const { heading, host, activity } = match;
        if (activity === null) continue; // Conflicting rules stay loose, even across sites.

        // A shared project can be more useful than a generic developer or
        // social group. Don't merge specific categories on a shared phrase.
        if (activity && activity.title !== 'Development' && activity.title !== 'Social') {
            if (!owner) add(activity, tab.id);
        } else {
            pages.push({ id: tab.id, title: heading, site: topicSite(host), owner, activity });
        }
    }

    // Each pass sees the new strip. The final one describes what's left to group.
    if (counts) {
        counts.available = available;
        counts.protectedTabs = protectedTabs;
    }
    const plans = planTopics(pages, groups);
    for (const page of pages) {
        if (!page.owner && !page.claimed && page.activity) add(page.activity, page.id);
    }
    for (const group of categories.values()) {
        if (group.tabIds.length >= 2 || existing.some(entry => entry.title === group.title)) plans.push(group);
    }
    return plans;
}
