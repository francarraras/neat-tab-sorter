# Privacy Policy

_Neat Tab Sorter 1.2.0 · Last updated December 25, 2026_

**Sorting and Undo are off until you choose “Allow local sorting on this device” in the User Guide or Settings.** Neat uses open tabs’ titles, addresses, last-used times and group names on this device to organize the window you choose. Remembering when new tabs open is a separate, optional choice in Settings. Both choices start unchecked.

Neat makes no network requests and sends no tab data to the developer. It has no ads, analytics, telemetry or remote code. Chrome may save and sync ordinary preferences and native tab groups through your Google account, as explained below.

## What Neat uses

- **When you sort or undo**, Neat reads the current window’s tabs and groups from Chrome. It uses titles, URLs (including pending addresses) and the times tabs were last active to work out the order. It uses tab positions, pinned state, split views, group membership and group names to keep tabs together. Neat does not read page bodies or query your browsing history. It does not save page titles, URLs or last-used times in extension storage.
- **If you enable Group tabs by activity**, Neat compares titles and sites on your device when you sort. It creates native Chrome groups with built-in labels like “Topic 1” or “Travel”, or the category names you choose. It never generates a name from your tab titles. It checks group names, colors and sharing status to recognize groups it still manages.
- **Only if you enable Remember opening times on this device**, Neat watches for new tabs across windows, even between sorts and when you use another order. To avoid dating restored pages as new, it checks whether a new tab already has an address and whether another tab opened it. It records the tab ID and the time it observed the opening, not a list of pages you visit. It does not backfill dates for existing tabs. Tabs with unknown dates sort last under Date opened.

## What stays in memory

Neat uses [Chrome session storage](https://developer.chrome.com/docs/extensions/reference/api/storage#storage-areas) on this device. These records never sync.

- **Undo and group history:** For each window, Neat keeps the previous tab order by ID, window and group IDs, tab placements and its own group labels and colors. This lets it undo its last change, reuse groups it created and respect tabs you remove from them. A sort that changes nothing preserves the prior Undo. Using Undo consumes it; a new sort that changes tabs replaces it. Closing a window clears its Undo and group history. Undo cannot recover closed tabs or windows.
- **Opening times:** Closing a tab removes its time. If Chrome replaces a tab, Neat carries its time over to the replacement ID. Turning off **Remember opening times on this device** clears all opening times without clearing Undo or group history.

Restarting the browser or disabling, reloading or updating Neat clears all session records. Turning off **Allow local sorting on this device** also clears them and turns off opening times. This does not move tabs back or delete groups saved by Chrome.

## What persists and what can sync

- **Your two choices** are saved in `chrome.storage.local` in this browser profile until you change them or remove the extension. They survive a restart but never sync. Choosing a sort order, syncing preferences or installing an update does not grant consent.
- **Your custom categories** (the names, domains and title phrases you enter) stay in `chrome.storage.local` until you remove them in Settings or uninstall Neat. Turning off grouping or local sorting stops matching without deleting your rules. The rules never sync. **Chrome may sync the names you choose** as part of native groups. Removing a rule does not remove those groups.
- **Ordinary sorting preferences**, such as the default order and whether to group tabs by activity, are saved in `chrome.storage.sync`. Chrome can sync them through your Google account. Date opened is disabled in Settings and the toolbar menu while opening times are off. If Date opened is saved or synced here, Neat uses URL instead until you enable opening times.
- **Native tab groups** belong to Chrome. Depending on your browser settings, Chrome may [save and sync groups and the tabs in them](https://support.google.com/chrome/answer/2391819?hl=en&co=GENIE.Platform%3DDesktop) through Google, including groups Neat creates. Clearing Neat’s memory does not clear Chrome’s copies. Manage saved groups and sync in Chrome.

## Permissions

- `tabs`: read titles and addresses across the selected window rather than just the active tab, and check for an existing address on newly opened tabs if you opt in.
- `tabGroups`: identify and move whole groups, and name and color new activity groups.
- `storage`: keep the choices, preferences and session records described above.
- `contextMenus`: offer Undo and the five sort orders on the extension icon’s right-click menu.

## Limited Use

Neat Tab Sorter’s use of information received from Google APIs, including Chrome extension APIs, complies with the [Limited Use requirements of the Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/limited-use). Neat uses that information only to organize your tabs and undo changes. It does not sell user data or use it for advertising, creditworthiness or lending.

## Changes and contact

Policy changes will appear here with a new date. For questions, use [Neat Tab Sorter support](https://github.com/francarraras/neat-tab-sorter/issues). Issues are public. Please leave out private tab titles, addresses and other personal information.
