import { loadSettings } from './settings.js';

const SORT_BY_HINTS = {
    title: 'Alphabetical by page title. Unread counters like "(3)" are ignored.',
    url: 'Alphabetical by address, ignoring "https://" and "www.".',
    custom: 'Puts tabs from each site side by side. This sort order alone doesn’t create Chrome groups.',
    lastAccessed: 'The tabs you used most recently come first.',
    openedAt: 'Newest tabs first, unknown dates last. Dates reset when you restart the browser.',
};

const form = document.getElementById('settings');
const status = document.getElementById('status');
const result = document.getElementById('activity-result');
const sortNow = document.getElementById('sort-now');
const undoNow = document.getElementById('undo-now');
let statusTimer;
let saving = 0;

function render(settings) {
    for (const [name, value] of Object.entries(settings)) {
        const field = form.elements[name];
        if (field?.type === 'checkbox') field.checked = value;
        else if (field) field.value = value;
    }
    updateControls();
}

function updateControls() {
    const { sortBy, groupByActivity } = form.elements;
    document.getElementById('sortBy-hint').textContent = SORT_BY_HINTS[sortBy.value] ?? '';
    document.getElementById('custom-settings').disabled = sortBy.value !== 'custom';
    sortNow.textContent = groupByActivity.checked ? 'Sort and group this window' : 'Sort this window';
}

function showStatus(message) {
    status.textContent = message;
    status.classList.add('visible');
    clearTimeout(statusTimer);
    statusTimer = setTimeout(() => status.classList.remove('visible'), 1600);
}

form.addEventListener('change', async ({ target }) => {
    // Don't let a fast click run the previous sort order while the write is pending.
    saving++;
    sortNow.disabled = undoNow.disabled = true;
    updateControls();
    try {
        await chrome.storage.sync.set({ [target.name]: target.type === 'checkbox' ? target.checked : target.value });
        result.textContent = 'Saved without moving tabs. Sort to apply your settings.';
        if (target.name !== 'groupByActivity' && target.name !== 'sortBy') showStatus('Saved');
    } catch (error) {
        showStatus(`Couldn't save: ${error.message}`);
        render(await loadSettings());
    } finally {
        sortNow.disabled = undoNow.disabled = --saving > 0;
    }
});

async function run(message, progress) {
    // Keep the visible choices consistent with the operation in flight.
    const focused = document.activeElement;
    form.disabled = true;
    result.textContent = progress;
    try {
        result.textContent = await chrome.runtime.sendMessage(message);
    } catch (error) {
        result.textContent = `Action interrupted: ${error.message}`;
    } finally {
        form.disabled = false;
        if (document.activeElement === document.body) focused.focus({ preventScroll: true });
    }
}

sortNow.addEventListener('click', () => run('sort-this-window', 'Sorting…'));
undoNow.addEventListener('click', () => run('undo-this-window', 'Restoring…'));

// Also reflects changes made from the toolbar icon's menu, or synced from another computer.
chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'sync') loadSettings().then(render);
});

loadSettings().then(settings => {
    render(settings);
    form.disabled = false;
});
