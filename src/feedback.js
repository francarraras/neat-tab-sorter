// Show the number of tabs grouped, otherwise the number moved, with details in the tooltip.
const SHOW_FOR_MS = 4000;
const SORT_COLOR = '#0d9488';
const UNDO_COLOR = '#5f6368';
const DEFAULT_TITLE = chrome.runtime.getManifest().action.default_title;

const timers = new Map(); // tab id -> timer that clears its badge

function groupingResult({ regrouped, groupNames, groupCounts }) {
    if (!groupNames) return 'Tab groups are unavailable in this browser.';
    const { available, protectedTabs } = groupCounts;
    const names = groupNames.length > 4
        ? `${groupNames.slice(0, 3).join(', ')} and ${groupNames.length - 3} more`
        : groupNames.join(', ');
    if (regrouped) {
        const loose = available ? ` ${tabs(available)} left ungrouped.` : '';
        return `${names}: grouped ${tabs(regrouped)} by activity.${loose}`;
    }

    const already = names ? `Already grouped: ${names}.` : '';
    if (already && !available) return already;
    let reason;
    if (!available) reason = 'No loose web tabs available to group.';
    else if (available === 1) reason = 'Only one web tab available. A new group needs two ungrouped tabs that match.';
    else reason = `No clear activity match among ${tabs(available)}.`;
    if (protectedTabs && !already) reason += ` Skipped ${tabs(protectedTabs)} you pinned, split, grouped or took out of a group.`;
    return already ? `${already} ${reason}` : reason;
}

export async function showSorted(windowId, result) {
    const { moved, regrouped, total, ms, groupByActivity } = result;
    let message;
    if (groupByActivity) {
        message = groupingResult(result);
        if (moved) message += ` Moved ${tabs(moved)} to sort.`;
        else if (!regrouped) message += ' Already sorted.';
    } else {
        message = moved
            ? `Sorted: moved ${moved} of ${tabs(total)} in ${duration(ms)}.`
            : `Already sorted: none of the ${tabs(total)} needed to move.`;
    }
    const changed = regrouped || moved;
    const title = changed ? `${message} Right-click to undo.` : message;
    await show(windowId, changed ? count(changed) : '✓', SORT_COLOR, title);
    return message;
}

export async function showUndone(windowId, result) {
    let message;
    if (!result) message = 'Nothing to undo in this window.';
    else if (result.regrouped) message = `Undone: ungrouped ${tabs(result.regrouped)} and restored the tab order.`;
    else if (result.moved) message = `Undone: moved ${tabs(result.moved)} back.`;
    else message = 'Undone: the tabs were already back in place.';
    const changed = result?.regrouped || result?.moved;
    await show(windowId, changed ? count(changed) : result ? '✓' : '–', UNDO_COLOR, message);
    return message;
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
