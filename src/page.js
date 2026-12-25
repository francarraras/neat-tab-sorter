// Shared by the settings, user guide and about pages.
import { loadAccess, setAccess } from './settings.js';

const { version } = chrome.runtime.getManifest();
for (const element of document.querySelectorAll('[data-version]')) element.textContent = `v${version}`;

// Both the install guide and Settings offer the same local, reversible choice.
const allow = document.getElementById('allowSorting');
if (allow) {
    const result = document.getElementById('access-result');
    loadAccess().then(({ allowSorting }) => {
        allow.checked = allowSorting;
        allow.disabled = false;
    });
    chrome.storage.onChanged.addListener((changes, area) => {
        if (area === 'local' && changes.allowSorting) allow.checked = changes.allowSorting.newValue === true;
    });
    allow.addEventListener('change', async () => {
        allow.disabled = true;
        try {
            await setAccess('allowSorting', allow.checked);
            result.textContent = allow.checked
                ? 'Ready. Click the Neat icon to sort this window.'
                : 'Local sorting is off. Undo, group history and opening times have been cleared.';
            if (allow.checked) document.getElementById('sortBy')?.focus();
        } catch (error) {
            allow.checked = (await loadAccess()).allowSorting;
            result.textContent = `Couldn't save your choice: ${error.message}`;
        } finally {
            allow.disabled = false;
        }
    });
}

// Shows the current shortcut for each [data-shortcut="<command name>"] element.
async function renderShortcuts() {
    const commands = await chrome.commands.getAll();
    for (const element of document.querySelectorAll('[data-shortcut]')) {
        const shortcut = commands.find(command => command.name === element.dataset.shortcut)?.shortcut;
        const kbd = document.createElement('kbd');
        kbd.textContent = shortcut;
        element.replaceChildren(shortcut ? kbd : 'not set');
        element.classList.toggle('unset', !shortcut);
    }
}

// chrome:// pages can't be linked to directly.
for (const element of document.querySelectorAll('[data-open-shortcuts]')) {
    element.addEventListener('click', event => {
        event.preventDefault();
        chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
    });
}

renderShortcuts();
// Pick up changes made on chrome://extensions/shortcuts in another tab.
window.addEventListener('focus', renderShortcuts);
