import { loadSettings, setAccess } from './settings.js';
import { setupCategoryEditor } from './category-editor.js';

const SORT_BY_HINTS = {
    title: 'Alphabetical by page title. Unread counters like "(3)" are ignored.',
    url: 'Alphabetical by address, ignoring "https://" and "www.".',
    custom: 'Puts tabs from each site side by side. This sort order alone doesn’t create Chrome groups.',
    lastAccessed: 'The tabs you used most recently come first.',
    openedAt: 'Newest first since you turned on opening times. Unknown dates come last.',
};

const form = document.getElementById('settings');
const status = document.getElementById('status');
const result = document.getElementById('activity-result');
const sortNow = document.getElementById('sort-now');
const undoNow = document.getElementById('undo-now');
let statusTimer;
let saving = 0;

function render(settings) {
    form.hidden = !settings.allowSorting;
    form.elements.sortBy.querySelector('[value="openedAt"]').disabled = !settings.rememberOpenTimes;
    for (const [name, value] of Object.entries(settings)) {
        const field = form.elements[name];
        if (field?.type === 'checkbox') field.checked = value;
        else if (field) field.value = value;
    }
    updateControls();
    if (settings.dateFallback) {
        document.getElementById('sortBy-hint').textContent = 'Date opened is saved, but opening times are off here. Using URL on this device.';
    }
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

// Don't let a fast click sort with the previous preferences or categories.
function setSaving(started) {
    saving += started ? 1 : -1;
    sortNow.disabled = undoNow.disabled = saving > 0;
}

setupCategoryEditor(setSaving);

form.addEventListener('change', async ({ target }) => {
    // The unnamed category fields submit explicitly to local storage.
    if (!target.name) return;
    setSaving(true);
    updateControls();
    try {
        if (target.name === 'rememberOpenTimes') {
            target.disabled = true;
            await setAccess(target.name, target.checked);
            render(await loadSettings());
            result.textContent = target.checked
                ? 'Date opened is available. Only new tabs will have opening times.'
                : 'Opening times cleared. Your last sort can still be undone.';
        } else {
            await chrome.storage.sync.set({ [target.name]: target.type === 'checkbox' ? target.checked : target.value });
            result.textContent = 'Saved without moving tabs. Sort to apply your settings.';
            if (target.name !== 'groupByActivity' && target.name !== 'sortBy') showStatus('Saved');
        }
    } catch (error) {
        showStatus(`Couldn't save: ${error.message}`);
        render(await loadSettings());
    } finally {
        target.disabled = false;
        setSaving(false);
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
    if (area === 'local' && changes.allowSorting) {
        result.textContent = 'Sorting preferences save automatically. Tabs move only when you sort.';
    }
    if (area === 'sync' || (area === 'local' && (changes.allowSorting || changes.rememberOpenTimes))) {
        loadSettings().then(render);
    }
});

loadSettings().then(settings => {
    render(settings);
    form.disabled = false;
});
