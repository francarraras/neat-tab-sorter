import { CATEGORIES } from './categories.js';

const COLORS = ['cyan', 'orange', 'green', 'purple', 'yellow', 'pink', 'blue', 'red', 'grey'];
const DOMAIN = /^(?:[\p{L}\p{N}](?:[\p{L}\p{M}\p{N}-]*[\p{L}\p{N}])?\.)+[\p{L}][\p{L}\p{M}\p{N}-]*$/u;
const clean = text => text.normalize('NFKC').trim().replace(/\s+/g, ' ');
const words = text => text.toLowerCase().match(/[\p{L}\p{M}\p{N}]+[+#]*/gu)?.join(' ');

export function makeCategory(name, input, others) {
    const title = clean(name);
    if (!title || title.length > 48) throw new Error('Choose a category name of 1–48 characters.');
    const sameName = category => category.title.toLowerCase() === title.toLowerCase();
    if (/^topic \d+$/i.test(title) || CATEGORIES.some(sameName) || others.some(sameName)) {
        throw new Error('That name is already in use or reserved. Choose another name.');
    }
    const terms = input.split(',').map(clean).filter(Boolean);
    if (!terms.length) throw new Error('Add a site or a title phrase.');
    for (const term of terms) {
        if (DOMAIN.test(term)) {
            if (!URL.canParse(`https://${term}`)) throw new Error('Check the domain name.');
        } else if (!words(term) || /[/@?:]|#(?!\s|$)/.test(term) ||
            (/^\S*\.\S*$/.test(term) && !/^"[^"]+"$/.test(term))) {
            throw new Error('Use a domain like example.org, not a full address, or enter a title phrase.');
        }
    }
    return { title, terms };
}

export function describeTerms(terms) {
    const sites = [];
    const titles = [];
    for (const term of terms) (DOMAIN.test(term) ? sites : titles).push(term);
    const summary = [];
    if (sites.length) summary.push(`Sites: ${sites.join(', ')}`);
    if (titles.length) summary.push(`Titles: ${titles.join(', ')}`);
    return summary.join(' · ');
}

// Compile only what the user typed. The native group gets their chosen label,
// never the matching terms, page titles or addresses.
export function customMatcher(categories) {
    const rules = categories.map(({ title, terms }, index) => {
        const hosts = [];
        const phrases = [];
        for (const term of terms) {
            if (DOMAIN.test(term)) hosts.push(new URL(`https://${term}`).hostname.replace(/^www\.(?=.+\.)/, ''));
            else phrases.push(` ${words(term)} `);
        }
        return { title, color: COLORS[index % COLORS.length], hosts, phrases };
    });
    return (title, host) => {
        let winner;
        let text;
        for (const rule of rules) {
            if (!rule.hosts.some(site => host === site || host.endsWith(`.${site}`))) {
                if (!rule.phrases.length) continue;
                text ??= ` ${words(title) ?? ''} `;
                if (!rule.phrases.some(phrase => text.includes(phrase))) continue;
            }
            if (winner) return null; // Two user rules disagree. Don't fall back to a guess.
            winner = rule;
        }
        return winner;
    };
}
