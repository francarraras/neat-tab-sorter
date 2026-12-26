// Match intent in titles, never in URL paths, queries or fragments.
const TRAVEL_SEARCH = /\b(?:flights? (?:to|from)|(?:google|cheap|direct|nonstop) flights|hotels? (?:in|near)|\p{L}+ hotels)\b/iu;
const TRIP_PLANNING = /\b(?:(?:flight|hotel) (?:booking|deals?|reservations?)|car rentals?|travel guides?)\b/i;

const SHOPPING = /\b(?:buying guide|price comparison|compare prices)\b/i;
const PRODUCT = /\b(?:monitors?|laptops?|headphones?)\b/i;
const STOREFRONTS = new Set(['amazon.com', 'bestbuy.com', 'ebay.com', 'etsy.com', 'target.com', 'walmart.com', 'newegg.com']);
const STORE_ACTION = /\b(?:shopping (?:cart|basket)|add to (?:cart|basket)|buy now|product reviews?|prices?|place (?:a )?bid)\b/i;
const BEFORE_PRODUCT = /\b(?:buy|shop|compare)\b|\bbest\s+$/i;
const AFTER_PRODUCT = /^\s+(?:deals?|prices?|reviews?|comparison|on sale)\b/i;

const TECH_REFERENCE = /\b(?:api|developer|javascript|typescript|python) (?:reference|docs|documentation)\b/i;
const DEVELOPMENT = /\b(?:pull requests?|code review|mdn web docs|stack overflow)\b/i;
const DEVELOPER_SITE = /(?:^|\.)(?:github\.com|stackoverflow\.com|developer\.mozilla\.org)$/;

// Match the actual social apps, not arbitrary subdomains, links or mentions in a title.
const SOCIAL_SITES = [
    'x.com', 'twitter.com', 'mobile.twitter.com', 'bsky.app', 'threads.net', 'threads.com',
    'reddit.com', 'old.reddit.com', 'facebook.com', 'm.facebook.com', 'instagram.com', 'linkedin.com',
];

function shoppingIntent(title, host) {
    if (SHOPPING.test(title)) return true;
    const product = PRODUCT.exec(title);
    // On a retailer, purchase or price evidence works for any product.
    // The storefront alone is not enough: account and support pages stay out.
    if (STOREFRONTS.has(host) && (product || STORE_ACTION.test(title))) return true;
    if (!product) return false;
    // "Best monitors" and "monitor reviews", not "monitor best practices".
    return BEFORE_PRODUCT.test(title.slice(0, product.index)) ||
        AFTER_PRODUCT.test(title.slice(product.index + product[0].length));
}

const LINKEDIN_JOBS = /^(?:\(\d+\) )?jobs(?:$| [|–—-] LinkedIn\b)/i;
// A conversation can concern anything. A chat site's name in the title
// doesn't make an invoice template an AI bill. Nor is French "j'ai" an AI cue.
const CHAT_SITES = new Set([
    'chatgpt.com', 'chat.openai.com', 'claude.ai', 'gemini.google.com', 'perplexity.ai',
    'copilot.microsoft.com', 'chat.mistral.ai', 'chat.deepseek.com', 'notebooklm.google.com',
]);
const AI_SUBJECT = /\b(?:(?<!['’])ai|genai|artificial intelligence|machine learning|deep learning|neural networks?|language models?|llms?|gpt[- ]?\d(?:\.\d)?[a-z]?)\b/i;
const AI_PRODUCT = /\b(?:claude|gemini|chatgpt) (?:\d|code|opus|sonnet|haiku|pro|plus|flash)\b/i;
const AI_PROVIDER = /\b(?:openai|chatgpt|anthropic|google gemini|deepseek)\b/i;

const travelIntent = title => TRAVEL_SEARCH.test(title) || TRIP_PLANNING.test(title);
const developer = {
    title: 'Development', color: 'purple',
    match: title => TECH_REFERENCE.test(title) || DEVELOPMENT.test(title),
};

// Sites are exact-host fallbacks. A title can instead identify, for example,
// a job search on LinkedIn or a billing page in an AI app.
export const CATEGORIES = [
    { title: 'Travel', color: 'blue', match: travelIntent },
    { title: 'Shopping', color: 'green', match: shoppingIntent },
    developer,
    { title: 'Social', color: 'pink', sites: SOCIAL_SITES },
    {
        title: 'Email', color: 'red',
        sites: ['mail.google.com', 'gmail.com', 'outlook.live.com', 'outlook.office.com', 'outlook.office365.com',
            'mail.yahoo.com', 'mail.proton.me', 'mail.protonmail.com'],
        cues: [
            /\b(?:email inbox|sent mail|unread emails?|compose (?:(?:a )?new |an )?email)\b/i,
            /\b(?:inbox|drafts|sent items)\b.{0,80}\b(?:gmail|outlook|proton mail|yahoo mail|webmail)\b/i,
        ],
    },
    {
        title: 'Feeds', color: 'orange',
        sites: ['feedly.com', 'inoreader.com', 'feedbin.com', 'newsblur.com', 'theoldreader.com'],
        cues: [/\b(?:(?:rss|atom) (?:feeds?|reader|subscriptions?)|feed reader|news reader)\b/i],
    },
    {
        title: 'Jobs', color: 'yellow',
        sites: ['indeed.com', 'glassdoor.com', 'jobs.lever.co', 'boards.greenhouse.io', 'job-boards.greenhouse.io',
            'jobs.ashbyhq.com', 'wellfound.com', 'weworkremotely.com'],
        match: (title, host) => host === 'linkedin.com' && LINKEDIN_JOBS.test(title),
        cues: [
            /\bjob (?:search|openings?|postings?|listings?|alerts?|applications?|board|vacancies)\b/i,
            /^jobs in\b|\b(?:(?:remote|full[- ]time|part[- ]time) jobs|jobs (?:at|near)|open positions|career opportunities|careers at|now hiring)\b/i,
        ],
    },
    {
        title: 'Learning', color: 'cyan',
        sites: ['coursera.org', 'edx.org', 'udemy.com', 'khanacademy.org', 'duolingo.com', 'classroom.google.com', 'ocw.mit.edu'],
        cues: [
            /\b(?:online (?:courses?|classes)|course (?:syllabus|catalog|materials?|overview)|lecture notes|video lectures?)\b/i,
            /\b(?:lesson plans?|practice quiz|study guide|exam prep|tutorial for beginners)\b/i,
        ],
    },
    {
        title: 'News', color: 'red',
        sites: ['news.google.com', 'news.ycombinator.com', 'reuters.com', 'apnews.com', 'bbc.com', 'cnn.com', 'theguardian.com', 'nytimes.com'],
        cues: [/\b(?:(?:breaking|world|local|latest) news|(?:latest|news|today['’]s) headlines|top stories|news roundup)\b/i],
    },
    {
        title: 'Culture', color: 'pink',
        sites: ['imdb.com', 'rottentomatoes.com', 'letterboxd.com', 'goodreads.com', 'artsandculture.google.com', 'variety.com'],
        cues: [
            /\b(?:(?:book|movie|film|theat(?:er|re)) reviews?|(?:movie|film) trailers?|film festival|movie showtimes|tv series)\b/i,
            /\b(?:pop culture|(?:art|museum) exhibitions?|art gallery|literary criticism)\b/i,
        ],
    },
    {
        title: 'Design', color: 'purple',
        sites: ['figma.com', 'dribbble.com', 'behance.net', 'canva.com', 'awwwards.com', 'fonts.google.com', 'coolors.co'],
        cues: [
            /\b(?:(?:ui|ux|graphic|web|logo|user interface|user experience) design|design systems?|design inspiration)\b/i,
            /\b(?:colou?r palettes?|brand identity|font pairing|ui kits?|ux research)\b/i,
        ],
    },
    {
        title: '3D & graphics', color: 'orange',
        sites: ['blender.org', 'docs.blender.org', 'sketchfab.com', 'cgtrader.com', 'threejs.org', 'shadertoy.com', 'polyhaven.com'],
        cues: [
            /\b3d (?:models?|modelling|modeling|renders?|rendering|printing|animation|graphics|assets?|design)\b/i,
            /\b(?:computer graphics|ray tracing|(?:fragment|vertex|webgl) shaders?|blender (?:tutorials?|rendering)|geometry nodes|texture mapping)\b/i,
        ],
    },
    {
        title: 'Space', color: 'blue',
        sites: ['nasa.gov', 'science.nasa.gov', 'jpl.nasa.gov', 'esa.int', 'space.com', 'spacex.com', 'spaceflightnow.com'],
        cues: [
            /\b(?:space (?:exploration|telescope|station|missions?|shuttle)|(?:rocket|satellite|nasa|spacex) launch(?:es)?|(?:lunar|moon|mars) missions?)\b/i,
            /\b(?:mars rover|moon landing|solar system|solar eclipse|orbital mechanics|exoplanets?)\b/i,
        ],
    },
    {
        title: 'Tasks', color: 'green',
        sites: ['todoist.com', 'app.todoist.com', 'trello.com', 'asana.com', 'app.asana.com', 'tasks.google.com',
            'to-do.office.com', 'ticktick.com', 'app.clickup.com'],
        cues: [/\b(?:to[- ]?do lists?|(?:my|overdue|project|today['’]s) tasks|task (?:list|board)|kanban board|sprint backlog|assigned to me)\b/i],
    },
    {
        title: 'Weather', color: 'cyan',
        sites: ['weather.com', 'accuweather.com', 'weather.gov', 'forecast.weather.gov', 'wunderground.com', 'metoffice.gov.uk', 'windy.com'],
        cues: [
            /\b(?:weather (?:forecast|radar|alerts?|conditions|today|tomorrow|map)|(?:current|hourly|local|severe|today['’]s) weather)\b/i,
            /\b(?:\d{1,2}[- ]day (?:weather|forecast)|rain forecast|hurricane tracker)\b/i,
        ],
    },
    {
        title: 'AI research', color: 'purple', ai: true,
        sites: ['huggingface.co', 'deepmind.google', 'ai.meta.com', 'lmarena.ai', 'artificialanalysis.ai'],
        cues: [
            /\b(?:research|benchmarks?|evaluations?|papers?|datasets?|technical reports?|fine[- ]?tuning|pre[- ]?training|neural networks?)\b/i,
            /\b(?:(?:ai|language|foundation|reasoning|diffusion|multimodal|frontier) models?|model (?:cards?|training|architecture|performance|comparisons?|releases?))\b/i,
            /^models(?:$| [|–—-] )/i,
        ],
    },
    {
        title: 'AI tools', color: 'blue', ai: true,
        sites: [...CHAT_SITES, 'openai.com', 'platform.openai.com', 'anthropic.com', 'console.anthropic.com',
            'aistudio.google.com', 'openrouter.ai', 'midjourney.com', 'cursor.com'],
        cues: [
            /\b(?:tools?|automation|automate|workflows?|assistants?|chatbots?|agents?|copilots?|prompt engineering)\b/i,
            /\b(?:image|video|text|code) generat(?:ion|ors?)\b/i,
        ],
    },
    {
        title: 'AI business', color: 'green', ai: true,
        sites: ['aibusiness.com'],
        cues: [
            /\b(?:business(?:es)?|enterprises?|adoption|startups?|funding|investments?|venture capital|valuation|revenue|market share|roi)\b/i,
        ],
    },
    {
        title: 'AI & society', color: 'red', ai: true,
        sites: ['partnershiponai.org', 'ainowinstitute.org', 'oecd.ai', 'artificialintelligenceact.eu'],
        cues: [
            /\b(?:ethics|ethical|regulations?|regulatory|governance|policy|policies|safety|society|ai act|responsible ai|bias|copyright)\b/i,
            /\b(?:(?:social|societal) impacts?|misinformation|deepfakes?|job displacement|job losses|ai (?:and|on|replaces?) jobs|future of work|human rights)\b/i,
        ],
    },
    {
        title: 'AI billing', color: 'yellow', ai: true,
        cues: [
            /\b(?:billing|credits|invoices?|(?:ai|llm|api|token|account) (?:usage|costs?|pricing)|credit balance|usage (?:limits?|dashboard|reports?)|subscription plans?)\b/i,
            /(?:^|[|:–—-] |\b(?:openai|chatgpt|anthropic) )(?:usage|pricing|costs|subscription)(?:$| [|–—-] )/i,
        ],
    },
    {
        title: 'Calendar', color: 'blue',
        sites: ['calendar.google.com', 'calendar.yahoo.com', 'calendar.proton.me', 'calendly.com', 'cal.com'],
        cues: [
            /\b(?:(?:my|event|google|outlook) calendar|calendar (?:events?|invites?)|schedule a meeting|meeting (?:invites?|invitation|schedule)|appointment schedule)\b/i,
            /^calendar\b.{0,80}\boutlook\b/i,
        ],
    },
    {
        title: 'Music', color: 'pink',
        sites: ['music.youtube.com', 'open.spotify.com', 'spotify.com', 'music.apple.com', 'soundcloud.com', 'bandcamp.com', 'tidal.com', 'deezer.com'],
        cues: [
            /\b(?:music videos?|official audio|lyric videos?|full album|album reviews?|live concert|song lyrics|sheet music|guitar chords|music playlists?)\b/i,
        ],
    },
    {
        title: 'Finance', color: 'green',
        sites: ['finance.yahoo.com', 'marketwatch.com', 'tradingview.com', 'investing.com', 'morningstar.com', 'investopedia.com', 'bankrate.com'],
        cues: [
            /\b(?:personal finance|stock market|(?:stock|share) prices?|investment portfolio|mutual funds?|exchange rates?|currency converter)\b/i,
            /\b(?:(?:savings|checking) accounts?|(?:credit card|bank) statements?|mortgage (?:calculator|rates?)|interest rates?|retirement savings|capital gains)\b/i,
        ],
    },
    {
        title: 'Recipes', color: 'orange',
        sites: ['allrecipes.com', 'seriouseats.com', 'foodnetwork.com', 'bbcgoodfood.com', 'simplyrecipes.com', 'epicurious.com', 'cooking.nytimes.com'],
        cues: [
            /\b(?:easy|quick|breakfast|lunch|dinner|dessert|vegetarian|vegan|chicken|pasta|pizza|soup|cake|cookies?|bread|pie|pancakes?) recipes?\b/i,
            /\b(?:how to (?:cook|bake)|cooking instructions|meal prep|ingredients and directions)\b/i,
        ],
    },
];

const bySite = new Map();
for (const category of CATEGORIES) {
    if (!category.sites) continue;
    for (const host of category.sites) bySite.set(host, category);
}

function hasIntent(category, title, host) {
    if (category.match?.(title, host)) return true;
    if (!category.cues) return false;
    for (const cue of category.cues) if (cue.test(title)) return true;
    return false;
}

/** A conflict stays loose; an unknown page can still supply evidence for a topic. */
export function matchCategory(title, host) {
    // Questions and repositories often name their subject (e.g. weather
    // forecasts). Keep the existing exception for conflicting trip or purchase intent.
    if (DEVELOPER_SITE.test(host)) return travelIntent(title) || shoppingIntent(title, host) ? null : developer;
    const fallback = bySite.get(host);
    const ai = AI_SUBJECT.test(title) || AI_PRODUCT.test(title) ||
        (!CHAT_SITES.has(host) && (fallback?.ai || AI_PROVIDER.test(title)));
    let match;
    for (const category of CATEGORIES) {
        if (category.ai && !ai) continue;
        if (!hasIntent(category, title, host)) continue;
        if (match) return null;
        match = category;
    }
    return match ?? fallback;
}
