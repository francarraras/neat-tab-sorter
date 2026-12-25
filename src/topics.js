// Only the plan leaves this module. Neither title words nor a fingerprint of them
// belongs in storage or in a Chrome group name (which Chrome can sync).
const COLORS = ['cyan', 'orange', 'yellow', 'red', 'grey'];

// Common title furniture is not evidence that two pages are about the same thing.
const GENERIC = new Set(`
    and are but can does for from get has how its just not our that the their this what when where which who why with you your
    been between comment difference faire make use using
    vous votre vos seu seus sua suas tuo tua nicht seite página
    account center dashboard email help home inbox index login mail moment new page policy privacy results search sign support welcome work
    amazon bing chrome facebook github gitlab google linkedin microsoft reddit stack overflow twitter wikipedia youtube
    about best blog community complete comparison compare example explained forum getting guide guides introduction
    latest learn more news notes official online overview post posts reference research review reviews site started
    tutorial update updates video watch website
    api bug code developer development doc docs documentation fix issue issues project projects pull readme
    release releases repository request requests setup test tests wiki
    buy deals flight flights hotel hotels monitor monitors price prices shopping travel
`.trim().split(/\s+/));

// A prompt and another screen word ("Access denied") aren't a topic.
// Keep the words available for substantive pairs like "browser security"
// and "access control", but don't mistake their capitalization for a name.
const PROMPTS = new Set(`
    blocked denied expired forbidden need needed required restricted unauthorized
    please wait continue check checking checkpoint challenge verify verification verifying
    error failed bad internal temporarily unavailable timeout timed something went wrong too many
    iniciar inicia inicie entrar connectez accedi denegado restringido refusé interdit requise negado negato verweigert erforderlich
`.trim().split(/\s+/));
const SCREEN_WORDS = new Set([...PROMPTS, ...`
    access permission permissions authentication authorization log signin session
    attention browser captcha recaptcha cloudflare human robot security connection gateway network server service
    acceso permiso sesión sesion cuenta accès connexion compte acesso sessão conta accesso zugriff anmeldung
`.trim().split(/\s+/)]);

function indexTitle(page, phrases, names) {
    const title = page.title.normalize('NFKC').replace(/\b(?:https?:\/\/|www\.)\S+/gi, ' ').replace(/\btime[- ]out\b/gi, 'timeout');
    let previous;
    let phrase;
    for (const match of title.matchAll(/[\p{L}\p{M}\p{N}]+/gu)) {
        const word = match[0].toLowerCase();
        const before = previous;
        const screen = SCREEN_WORDS.has(word);
        const prompt = screen && SCREEN_WORDS.has(before) && (PROMPTS.has(before) || PROMPTS.has(word));
        // Wait one word: "Acme Security" isn't evidence in "Acme Security Checkpoint".
        if (phrase && !prompt) record(phrases, phrase, page);
        phrase = null;
        previous = word;
        if (prompt || word.length < 3 || GENERIC.has(word) || !/\p{L}/u.test(word)) {
            if (word !== 'project') previous = null;
            continue;
        }
        if (before && before !== 'project' && before !== word) phrase = `${before} ${word}`;
        if (word.length < 4) continue;
        const repo = title[match.index - 1] === '/' && /[\w-]/.test(title[match.index - 2] ?? '');
        const named = before === 'project' || repo;
        if (screen && !named) continue;
        const entry = record(names, word, page);
        const identifier = named || /\p{Ll}\p{Lu}/u.test(match[0]);
        const heading = match.index === 0 && /\p{Lu}/u.test(match[0]);
        if (identifier || heading) {
            entry.signals ??= new Map();
            if (identifier || !entry.signals.has(page)) entry.signals.set(page, identifier);
        }
    }
    if (phrase) record(phrases, phrase, page);
}

function record(index, key, page) {
    let entry = index.get(key);
    if (!entry) index.set(key, entry = { pages: [] });
    if (entry.pages.at(-1) !== page) entry.pages.push(page);
    return entry;
}

// Approximate a site for matching, not security. Don't count two departments
// on the same domain as independent evidence. Keep e.g. a.co.uk and b.co.uk apart.
export function topicSite(host) {
    if (/^[\d.]+$/.test(host)) return host;
    const depth = /\.(?:ac|co|com|edu|gov|net|org)\.[a-z]{2}$/.test(host) ? 3 : 2;
    return host.split('.').slice(-depth).join('.');
}

const crossesSites = pages => pages.some(page => page.site !== pages[0].site);

function distinctTopic(pages) {
    if (!crossesSites(pages)) return false;
    const activity = pages[0].activity;
    // A destination or product alone doesn't replace Travel or Shopping.
    if (activity?.title !== 'Travel' && activity?.title !== 'Shopping') return true;
    return pages.some(page => page.activity !== activity);
}

function confirmsName({ signals }, pages) {
    if (!signals || pages.length < 2) return false;
    let headings = 0;
    let identified = false;
    for (const page of pages) {
        if (signals.has(page)) headings++;
        if (signals.get(page)) identified = true;
    }
    // A repository or project cue needs a second heading. Without one,
    // require a third title, and don't count identical boilerplate copies.
    return headings >= 2 && (identified || (pages.length >= 3 && pages.some(page => page.title !== pages[0].title)));
}

function findTopics(pages) {
    const phrases = new Map();
    const names = new Map();
    for (const page of pages) indexTitle(page, phrases, names);
    const candidates = [];
    for (const phrase of phrases.values()) {
        if (!distinctTopic(phrase.pages)) continue;
        for (const page of phrase.pages) page.hasPhrase = true;
        candidates.push(phrase);
    }
    for (const name of names.values()) {
        const { pages } = name;
        if (!confirmsName(name, pages) || !distinctTopic(pages)) continue;
        // A broad word must not swallow a more specific phrase (e.g. two
        // projects mentioning JavaScript). It can subsume a subtask if the
        // project is independently established outside those phrase matches.
        if (pages.some(page => page.hasPhrase)) {
            const independent = pages.filter(page => !page.hasPhrase);
            // A single overlapping page can't be a phrase group by itself.
            // Keep it as a contested match until bridges are removed below.
            if (pages.length - independent.length >= 2 &&
                (!confirmsName(name, independent) || !crossesSites(independent))) continue;
        }
        candidates.push(name);
    }

    // Several overlapping phrases can identify the same pages. Count subsets
    // only once, but leave a page bridging independent topics unassigned.
    const topics = [];
    for (const topic of candidates.sort((a, b) => b.pages.length - a.pages.length)) {
        const members = topic.pages;
        if (members[0].topics?.some(other => members.every(page => page.topics?.includes(other)))) continue;
        for (const page of members) {
            (page.topics ??= []).push(topic);
            if (page.topics.length > 1) page.claimed = true;
        }
        topics.push(topic);
    }
    return topics;
}

/** Marks topic evidence on pages so even ambiguous tabs skip broad category fallback. */
export function planTopics(pages, groups) {
    if (!pages.some(page => !page.owner) || !crossesSites(pages)) return [];
    const plans = [];
    const taken = new Set(groups.map(group => group.title));
    let number = 0;
    for (const topic of findTopics(pages)) {
        const members = topic.pages.filter(page => !page.claimed);
        // A discarded comparison can't supply the deciding vote for a weak name.
        if (!distinctTopic(members) || (topic.signals && !confirmsName(topic, members))) continue;
        const loose = members.filter(page => !page.owner);
        if (!loose.length) continue;
        const anchors = members.filter(page => page.owner);
        let group = anchors[0]?.owner;
        if (group) {
            // Re-identify a live group from its own members, not a single tab a
            // user navigated elsewhere or a title now shared by two groups.
            if (!crossesSites(anchors) || anchors.some(page => page.owner !== group)) continue;
        } else {
            do { number++; } while (taken.has(`Topic ${number}`));
            group = { title: `Topic ${number}`, color: COLORS[(number - 1) % COLORS.length] };
        }
        for (const page of loose) page.claimed = true;
        plans.push({ title: group.title, color: group.color, tabIds: loose.map(page => page.id) });
    }
    return plans;
}
