// Show the number of tabs grouped, otherwise the number moved, with details in the tooltip.
const SHOW_FOR_MS = 4000;
const SORT_COLOR = '#0d9488';
const UNDO_COLOR = '#5f6368';
const DEFAULT_TITLE = chrome.runtime.getManifest().action.default_title;

const timers = new Map(); // tab id -> timer that clears its badge

export async function showSorted(windowId, { moved, regrouped, total, ms, groupByActivity, groupNames }) {
    let title;
    if (regrouped) {
        title = `${groupNames.join(', ')}: grouped ${tabs(regrouped)} by activity in ${duration(ms)}. Right-click the Neat icon to undo.`;
    } else if (groupByActivity) {
        if (!groupNames) title = 'Tab groups are unavailable in this browser.';
        else if (groupNames.length) title = `No new activity matches. Already grouped: ${groupNames.join(', ')}.`;
        else title = 'No new activity matches in this window. A new group needs two ungrouped tabs for the same activity, like two posts on X.';
        if (moved) title += ` Moved ${tabs(moved)}. Right-click the Neat icon to undo.`;
    } else {
        title = moved
            ? `Sorted: moved ${moved} of ${tabs(total)} in ${duration(ms)}. Right-click to undo.`
            : `Already sorted: none of the ${tabs(total)} needed to move.`;
    }
    const changed = regrouped || moved;
    await show(windowId, changed ? count(changed) : '✓', SORT_COLOR, title);
    return title;
}

export function showUndone(windowId, result) {
    if (!result) return show(windowId, '–', UNDO_COLOR, 'Nothing to undo in this window.');
    if (result.regrouped) {
        return show(windowId, count(result.regrouped), UNDO_COLOR, `Undone: ungrouped ${tabs(result.regrouped)} and restored the tab order.`);
    }
    return result.moved
        ? show(windowId, count(result.moved), UNDO_COLOR, `Undone: moved ${tabs(result.moved)} back.`)
        : show(windowId, '✓', UNDO_COLOR, 'Undone: the tabs were already back in place.');
}

async function show(windowId, text, color, title) {
    // Badges are per tab: show it on the tab you're looking at.
    const [tab] = await chrome.tabs.query({ active: true, windowId });
    if (!tab) return;
    const tabId = tab.id;
    clearTimeout(timers.get(tabId));
    await Promise.all([
        chrome.action.setBadgeText({ tabId, text }),
        chrome.action.setBadgeBackgroundColor({ tabId, color }),
        chrome.action.setBadgeTextColor?.({ tabId, color: '#ffffff' }), // Chrome 110+
        chrome.action.setTitle({ tabId, title }),
    ]);
    timers.set(tabId, setTimeout(() => {
        timers.delete(tabId);
        // The tab may be gone by now.
        chrome.action.setBadgeText({ tabId, text: '' }).catch(() => {});
        chrome.action.setTitle({ tabId, title: DEFAULT_TITLE }).catch(() => {});
    }, SHOW_FOR_MS));
}

const count = n => (n > 999 ? '999+' : String(n));
const tabs = n => `${n} tab${n === 1 ? '' : 's'}`;
const duration = ms => (ms < 1000 ? `${Math.max(1, Math.round(ms))} ms` : `${(ms / 1000).toFixed(1)} s`);
