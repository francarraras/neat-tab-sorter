// Only the plan leaves this module. Neither title words nor a fingerprint of them
// belongs in storage or in a Chrome group name (which Chrome can sync).
const COLORS = ['cyan', 'orange', 'pink', 'yellow', 'red', 'grey'];

// Common title furniture is not evidence that two pages are about the same thing.
const GENERIC = new Set(`
    and are but can for from has how its not our that the their this what when where which who why with you your
    account dashboard email help home inbox index login mail new page results search sign support welcome work
    amazon bing chrome facebook github gitlab google linkedin microsoft reddit stack overflow twitter wikipedia youtube
    about best blog community complete comparison compare example explained forum getting guide guides introduction
    latest learn more news notes official online overview post posts reference research review reviews site started
    tutorial update updates video watch website
    api bug code developer development doc docs documentation fix issue issues project projects pull readme
    release releases repository request requests setup test tests wiki
    buy deals flight flights hotel hotels monitor monitors price prices shopping travel
`.trim().split(/\s+/));

function indexTitle(page, phrases, names) {
    const title = page.title.normalize('NFKC').replace(/\b(?:https?:\/\/|www\.)\S+/gi, ' ');
    let previous;
    for (const match of title.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
        const word = match[0].toLowerCase();
        const before = previous;
        previous = word;
        if (word.length < 3 || GENERIC.has(word) || !/\p{L}/u.test(word)) {
            if (word !== 'project') previous = null;
            continue;
        }
        if (before && before !== 'project' && before !== word) record(phrases, `${before} ${word}`, page);
        if (word.length < 4) continue;
        const entry = record(names, word, page);
        // One ordinary word alone is weak. Look for a named project, a repository
        // slug or a mixed-case identifier, or require a third corroborating title.
        const repo = title[match.index - 1] === '/' && /[\w-]/.test(title[match.index - 2] ?? '');
        entry.identifier ||= before === 'project' || repo || /\p{Ll}\p{Lu}/u.test(match[0]);
        entry.capitalized ||= /\p{Lu}/u.test(match[0]);
    }
}

function record(index, key, page) {
    let entry = index.get(key);
    if (!entry) index.set(key, entry = { pages: [] });
    if (entry.pages.at(-1) !== page) entry.pages.push(page);
    return entry;
}

const crossesSites = pages => pages.some(page => page.host !== pages[0].host);

function findTopics(pages) {
    const phrases = new Map();
    const names = new Map();
    for (const page of pages) indexTitle(page, phrases, names);
    const candidates = [];
    for (const [phrase, { pages }] of phrases) {
        if (!crossesSites(pages)) continue;
        // A shared word like "North" must not merge North Star and North Wind.
        for (const word of phrase.split(' ')) names.delete(word);
        candidates.push(pages);
    }
    for (const { pages, identifier, capitalized } of names.values()) {
        if (!identifier && !(capitalized && pages.length >= 3)) continue;
        if (!crossesSites(pages)) continue;
        // A shared destination or brand alone doesn't replace Travel or Shopping.
        const activity = pages[0].activity;
        if (activity && activity.title !== 'Development' && pages.every(page => page.activity === activity)) continue;
        candidates.push(pages);
    }

    // Several overlapping phrases can identify the same pages. Count subsets
    // only once, but leave a page bridging independent topics unassigned.
    const topics = [];
    for (const members of candidates.sort((a, b) => b.length - a.length)) {
        if (members[0].topics?.some(topic => members.every(page => page.topics?.includes(topic)))) continue;
        for (const page of members) (page.topics ??= []).push(members);
        topics.push(members);
    }
    return topics;
}

/** Marks topic evidence on pages so even ambiguous tabs skip broad category fallback. */
export function planTopics(pages, groups) {
    if (!crossesSites(pages)) return [];
    const plans = [];
    const taken = new Set(groups.map(group => group.title));
    let number = 0;
    for (const topic of findTopics(pages)) {
        const members = topic.filter(page => page.topics.length === 1);
        const loose = members.filter(page => !page.owner);
        if (!loose.length) continue;
        const anchors = members.filter(page => page.owner);
        let group = anchors[0]?.owner;
        if (group) {
            // Re-identify a live group from its own members, not a single tab a
            // user navigated elsewhere or a title now shared by two groups.
            if (!crossesSites(anchors) || anchors.some(page => page.owner !== group)) continue;
        } else {
            if (!crossesSites(loose)) continue;
            do { number++; } while (taken.has(`Topic ${number}`));
            group = { title: `Topic ${number}`, color: COLORS[(number - 1) % COLORS.length] };
        }
        plans.push({ title: group.title, color: group.color, tabIds: loose.map(page => page.id) });
    }
    return plans;
}
