# Privacy Policy

_Neat Tab Sorter, last updated December 23, 2026_

Neat Tab Sorter doesn't collect, sell or share any personal data, and it never sends data anywhere. It has no ads, no analytics and no remote code, and it makes no network requests.

## What the extension uses, and why

- **Tab titles, addresses (URLs) and last-used times** in the window you're sorting. Neat uses these on your device to work out the new order and, if you choose, to group related tabs. When a tab appears, it also checks whether the tab already has a page address and whether another tab opened it, to avoid dating restored pages as new. Neat doesn't store or transmit page titles, addresses or last-used times.
- **Tab group names**, to put your groups in order. With activity grouping on, Neat creates ordinary Chrome groups with labels such as “Topic 1” or “Travel”, never text copied from pages. Neat checks open tab titles again on each sort rather than saving topic words. [Chrome may save and sync groups](https://support.google.com/chrome/answer/2391819) depending on your browser settings.
- **Each new tab's ID and opening time**, so you can choose Date opened at any time. Neat records these in `chrome.storage.session` even when you use another sort order. They stay in memory on this device, never sync, and are removed when the tab closes. Restarting the browser or disabling, reloading or updating the extension clears all opening times.
- **Your settings**, such as which sort order you prefer. They're saved with `chrome.storage.sync`, so if you use Chrome sync they're synced to your other computers by Chrome, through your Google account. The extension's developer can't see them.
- **Each window's previous order and activity groups**, to undo the last sort, recognize groups Neat created and avoid putting tabs back after you remove them yourself. Neat keeps tab and group IDs, numbered topic or fixed activity labels and colors in `chrome.storage.session`, only on this device until you close the window or restart your browser.

## Permissions

- `tabs`: read tab titles, addresses and last-used times, move tabs, group matches and undo those additions.
- `tabGroups`: identify groups, name and color new ones, and move groups without splitting them.
- `storage`: save settings, opening times, undo information and activity group details as described above.
- `contextMenus`: add "Undo last sort" and sort options to the toolbar icon's right-click menu.

## Changes and contact

If this policy changes, the new version will be published here with a new date. Questions? Open an issue at https://github.com/francarraras/neat-tab-sorter/issues.
