import { loadSettings } from './settings.js';

const SORT_BY_HINTS = {
    title: 'Alphabetical by page title. Unread counters like "(3)" are ignored.',
    url: 'Alphabetical by address, ignoring "https://" and "www.".',
    custom: 'Keeps tabs from the same site together, without reordering the sites. See "Custom sort" below.',
    lastAccessed: 'The tabs you used most recently come first.',
    openedAt: 'Newest tabs first, unknown dates last. Dates reset when you restart the browser.',
};

const form = document.getElementById('settings');
const status = document.getElementById('status');
const activityActions = document.getElementById('activity-actions');
const activityResult = document.getElementById('activity-result');
const sortNow = document.getElementById('sort-now');
let statusTimer;

function render(settings) {
    for (const [name, value] of Object.entries(settings)) {
        const field = form.elements[name];
        if (field?.type === 'checkbox') field.checked = value;
        else if (field) field.value = value;
    }
    const { sortBy } = form.elements;
    document.getElementById('sortBy-hint').textContent = SORT_BY_HINTS[sortBy.value] ?? '';
    document.getElementById('custom-settings').disabled = sortBy.value !== 'custom';
    activityActions.hidden = !settings.groupByActivity;
    activityResult.textContent = '';
}

function showStatus(message) {
    status.textContent = message;
    status.classList.add('visible');
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => status.classList.remove('visible'), 1600);
}

form.addEventListener('change', async ({ target }) => {
    try {
        await chrome.storage.sync.set({ [target.name]: target.type === 'checkbox' ? target.checked : target.value });
        showStatus('Saved');
    } catch (error) {
        showStatus(`Couldn't save: ${error.message}`);
    }
});

sortNow.addEventListener('click', async () => {
    sortNow.disabled = true;
    activityResult.textContent = 'Sorting…';
    try {
        activityResult.textContent = await chrome.runtime.sendMessage('sort-this-window');
    } catch (error) {
        activityResult.textContent = `Couldn't sort: ${error.message}`;
    } finally {
        sortNow.disabled = false;
    }
});

// Also reflects changes made from the toolbar icon's menu, or synced from another computer.
chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync') loadSettings().then(render);
});

loadSettings().then(render);
