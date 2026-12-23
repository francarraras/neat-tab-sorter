# Privacy Policy

_Neat Tab Sorter, last updated December 23, 2026_

Neat Tab Sorter doesn't collect, sell or share any personal data, and it never sends data anywhere. It has no ads, no analytics and no remote code, and it makes no network requests.

## What the extension uses, and why

- **Tab titles, addresses (URLs) and last-used times** in the window you're sorting. Neat uses these on your device to work out the new order. When a tab appears, it also checks whether the tab already has a page address and whether another tab opened it, to avoid dating restored pages as new. Titles, addresses and last-used times aren't saved or sent anywhere.
- **Tab group names**, to put your groups in order.
- **Each new tab's ID and opening time**, so you can choose Date opened at any time. Neat records these in `chrome.storage.session` even when you use another sort order. They stay in memory on this device, never sync, and are removed when the tab closes. Restarting the browser or disabling, reloading or updating the extension clears all opening times.
- **Your settings**, such as which sort order you prefer. They're saved with `chrome.storage.sync`, so if you use Chrome sync they're synced to your other computers by Chrome, through your Google account. The extension's developer can't see them.
- **Each window's tab order from just before its last sort**, so the sort can be undone. It's kept in `chrome.storage.session`: only on your device, only until you close the window or restart your browser.

## Permissions

- `tabs`: read tab titles, addresses and last-used times, and move tabs.
- `tabGroups`: read tab group names and move groups without splitting them.
- `storage`: save your settings, opening times and undo order as described above.
- `contextMenus`: add "Undo last sort" and sort options to the toolbar icon's right-click menu.

## Changes and contact

If this policy changes, the new version will be published here with a new date. Questions? Open an issue at https://github.com/francarraras/neat-tab-sorter/issues.
