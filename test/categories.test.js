import assert from 'node:assert/strict';
import test from 'node:test';
import { planActivityGroups } from '../src/activities.js';

const tab = (id, title, host = 'example.test') => ({ id, title, url: `https://${host}/` });

function members(tabs, options) {
    return Object.fromEntries(planActivityGroups(tabs, options).map(({ title, tabIds }) => [title, tabIds]));
}

test('a specialist app and an independent title can form a group, but a lookalike cannot join', () => {
    for (const [category, title, host, appTitle] of [
        ['Email', 'Compose an email', 'mail.google.com', 'Inbox (3)'],
        ['Feeds', 'RSS feed subscriptions', 'feedly.com', 'Unread'],
        ['Jobs', 'Remote jobs in publishing', 'jobs.lever.co', 'Editor'],
        ['Learning', 'Optics lecture notes', 'coursera.org', 'Week 2'],
        ['News', 'Latest headlines', 'reuters.com', 'Markets'],
        ['Culture', 'Film festival programme', 'letterboxd.com', 'Watchlist'],
        ['Design', 'Choosing colour palettes', 'figma.com', 'Recent files'],
        ['3D & graphics', 'Ray tracing with fragment shaders', 'sketchfab.com', 'Explore'],
        ['Space', 'Rocket launch schedule', 'science.nasa.gov', 'Images'],
        ['Tasks', 'Spring cleaning to-do list', 'app.todoist.com', 'Today'],
        ['Weather', 'Hourly weather forecast', 'accuweather.com', 'London'],
        ['Calendar', 'Schedule a meeting', 'calendar.google.com', 'Week of July 7'],
        ['Music', 'Sheet music for piano', 'open.spotify.com', 'Recently played'],
        ['Finance', 'Mortgage calculator', 'finance.yahoo.com', 'Markets'],
        ['Recipes', 'Banana bread recipe', 'cooking.nytimes.com', 'Saved'],
    ]) {
        assert.deepEqual(members([
            tab(1, title),
            tab(2, 'Home', `other.${host}`),
            tab(3, 'Home', `${host}.example.test`),
            tab(4, appTitle, host),
            tab(5, 'Home', `${host}@example.test`),
        ]), { [category]: [1, 4] }, category);
    }
});

test('retail price comparisons count across products, not account pages or lookalike stores', () => {
    assert.deepEqual(members([
        tab(1, 'Compare bicycle prices', 'www.ebay.com'),
        tab(2, 'Shopping basket', 'etsy.com'),
        tab(3, 'Account settings', 'amazon.com'),
        tab(4, 'Shipping support', 'ebay.com'),
        tab(5, 'Subscription prices', 'etsy.com.example.test'),
    ]), { Shopping: [1, 2] });
});

test('the same AI platform supports five intents; clear titles also beat news and social sites', () => {
    const platform = 'platform.openai.com';
    assert.deepEqual(members([
        tab(1, 'Benchmark results for small models', platform),
        tab(2, 'Workflow automation', platform),
        tab(3, 'Adoption by small businesses', platform),
        tab(4, 'Ethics and safety', platform),
        tab(5, 'Usage', platform),
        tab(6, 'Language model evaluation', 'arxiv.org'),
        tab(7, 'AI coding assistants', 'youtube.com'),
        tab(8, 'AI startup funding', 'reuters.com'),
        tab(9, 'The EU AI Act explained', 'reddit.com'),
        tab(10, 'Remaining API credits', 'console.anthropic.com'),
        tab(11, 'New chat', 'claude.ai'),
        tab(12, 'AI ethics and enterprise adoption', platform),
        tab(13, 'AI benchmarks and billing', 'x.com'),
        tab(14, 'Claude Sonnet benchmarks'),
        tab(15, 'LLM costs per request'),
    ]), {
        'AI research': [1, 6, 14], 'AI tools': [2, 7, 11], 'AI business': [3, 8],
        'AI & society': [4, 9], 'AI billing': [5, 10, 15],
    });
});

test('chat topics, French contractions and software project subjects are not AI account activity', () => {
    assert.deepEqual(members([
        tab(1, 'Invoice template help | ChatGPT', 'chatgpt.com'),
        tab(2, 'Billing dispute email - Claude', 'claude.ai'),
        tab(3, 'Ce que j’ai appris de ma startup'),
        tab(4, "J'ai une startup"),
        tab(5, 'python - Parse weather forecast JSON - Stack Overflow', 'stackoverflow.com'),
        tab(6, 'openai/openai-agents-python: multi-agent workflows', 'github.com'),
        tab(7, 'ChatGPT Plus billing', 'chatgpt.com'),
        tab(8, 'Claude Pro subscription invoices', 'claude.ai'),
    ]), { 'AI tools': [1, 2], Development: [5, 6], 'AI billing': [7, 8] });
});

test('a service can host different activities; an ordinary video is not a music tab', () => {
    assert.deepEqual(members([
        tab(1, 'Home', 'www.youtube.com'),
        tab(2, 'Official Music Video', 'youtube.com'),
        tab(3, 'New releases', 'music.youtube.com'),
        tab(4, 'Jobs | LinkedIn', 'www.linkedin.com'),
        tab(5, 'Job search', 'example.test'),
        tab(6, 'Connections', 'linkedin.com'),
        tab(7, 'News', 'linkedin.com'),
        tab(8, 'Calendar – Outlook', 'outlook.live.com'),
        tab(9, 'Meeting invitation', 'example.test'),
        tab(10, 'Inbox', 'outlook.live.com'),
        tab(11, 'Drafts', 'mail.proton.me'),
    ]), { Music: [2, 3], Jobs: [4, 5], Social: [6, 7], Calendar: [8, 9], Email: [10, 11] });
});

test('weak words, unrelated usage pages and conflicting intents cannot join existing groups', () => {
    const existing = [
        'Tasks', 'Jobs', 'Learning', 'Space', 'Music', 'Finance', 'Weather', 'Social',
        'AI tools', 'AI research', 'AI business', 'AI & society', 'AI billing',
    ].map((title, id) => ({ title, id }));
    assert.deepEqual(members([
        tab(1, 'Work tools'),
        tab(2, 'Jobs'),
        tab(3, 'Course correction'),
        tab(4, 'Free disk space'),
        tab(5, 'Music', 'youtube.com'),
        tab(6, 'Bill of materials'),
        tab(7, 'API usage and credits'),
        tab(8, 'Research papers'),
        tab(9, 'Business adoption'),
        tab(10, 'Home', 'help.chatgpt.com'),
        tab(11, 'Home', 'chatgpt.com.example.test'),
        tab(12, 'Home', 'example.test/usage?app=chatgpt.com#credits'),
        tab(13, 'Rocket launch and weather forecast', 'x.com'),
        tab(14, 'School policy'),
        tab(15, 'https://docs.example/AI-research?ref=AI'),
    ], { existing }), {});
});
