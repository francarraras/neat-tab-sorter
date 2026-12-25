# Chrome Web Store listing

Everything to paste into the [developer dashboard](https://chrome.google.com/webstore/devconsole), tab by tab. The images and video in this folder are drawn by `npm run media`, except the settings-page screenshots, which come from `npm run screenshots`.

## Package

Upload `dist/neat-tab-sorter-v<version>.zip` (from `npm run package`, or attached to the GitHub release). The name, summary and icon come from `src/manifest.json`:

- **Name:** Neat Tab Sorter
- **Summary** (132 characters max): Sort tabs by title, URL, site, recent use or date opened in one click. Keep groups intact and undo the last sort.

## Store listing

**Description**

```text
Neat Tab Sorter puts the tabs in your window in order with one click on its toolbar icon, or with Alt+Shift+S.

• Only moves what's out of place: re-sorting a sorted window changes nothing. The icon shows how many tabs were grouped, otherwise how many moved.
• Optional: turn on Group tabs by activity in Settings to group tabs about the same project or topic across sites. Neat also recognizes Travel, Shopping, Development and Social. A new group needs two clear matches. Uncertain tabs stay loose.
• Tab groups stay intact. Groups come first, ordered by name (number them "1. Work", "2. Trip", "10. Later" to choose their order), or keep your own group order.
• Choose "Undo last sort" in Settings or right-click the icon to restore the previous order in this window during this browser session.
• Natural order: "Episode 2" comes before "Episode 10", upper and lower case are treated the same, and unread counters like "(3) Inbox" don't make tabs jump around.
• Pinned tabs are left alone unless you choose to sort them, and tabs in a split view are never pulled apart.

FIVE WAYS TO SORT
• Title
• URL (ignoring "https://" and "www.")
• Site (custom order): puts pages from each site side by side without creating Chrome groups
• Recently used: most recent first
• Date opened: newest tabs in this browser session first, unknown dates last
Pick one in Settings, or straight from the icon's right-click menu.

ALSO
• Only the window you're in is sorted. Nothing is closed, reloaded or unpinned. Undo reverses the last sort's additions to groups Neat still manages.
• Works with tab suspenders based on The Great Suspender, such as The Marvellous Suspender: suspended tabs are sorted by their real address, or grouped together if you prefer.
• Settings save automatically, sync with your browser profile, and follow your system's light or dark mode.

PRIVACY
Neat Tab Sorter doesn't collect or send any data, and has no ads, analytics or remote code. Sorting and grouping happen on your computer. Chrome may save and sync native tab groups.
It remembers new tabs' IDs and opening times in memory until you close them or restart your browser.

Free and open source (GPL-3.0): https://github.com/francarraras/neat-tab-sorter
Based on Simple Tab Sorter by Peter White.
```

- **Category:** Productivity → Workflow & Planning (Tools also fits)
- **Language:** English

**Graphic assets**

| Field | File |
| --- | --- |
| Store icon (128×128) | `icon-128.png` |
| Global promo video | YouTube link to `demo-video.mp4` (upload it to YouTube first; Unlisted is fine) |
| Screenshots (1280×800), in this order | `screenshot-1-sort.png`, `screenshot-2-groups.png`, `screenshot-3-menu.png`, `screenshot-4-settings.png`, `screenshot-5-settings-dark.png` |
| Small promo tile (440×280) | `promo-small-440x280.png` |
| Marquee promo tile (1400×560, optional) | `promo-marquee-1400x560.png` |

**Additional fields**

- **Homepage URL:** https://github.com/francarraras/neat-tab-sorter
- **Support URL:** https://github.com/francarraras/neat-tab-sorter/issues
- **Mature content:** No

## Privacy practices

**Single purpose description**

```text
Neat Tab Sorter sorts the current window by title, URL, site, recent use or date opened, optionally grouping related tabs. It keeps existing groups, split views and pinned tabs intact and can undo the last sort.
```

**Permission justifications**

- **tabs:**
  ```text
  The extension reads titles, URLs and last-used times to sort tabs and optionally group matches. It moves tabs with chrome.tabs.move, groups matches with chrome.tabs.group and undoes additions with chrome.tabs.ungroup. Neat never stores or sends page titles, addresses or last-used times. Tab events let it remember when each tab was opened.
  ```
- **tabGroups:**
  ```text
  Identifies groups, names and colors newly created activity groups, and moves groups as a whole without splitting them.
  ```
- **storage:**
  ```text
  chrome.storage.sync stores settings. chrome.storage.session keeps the previous order and activity group details (tab and group IDs, numbered or fixed labels and colors) until the window closes, and each new tab's ID and opening time until the tab closes. Session data clears on browser restart.
  ```
- **contextMenus:**
  ```text
  Adds "Undo last sort" and quick sort-order choices to the right-click menu of the extension's toolbar icon.
  ```

**Remote code:** No, I am not using remote code.

**Data usage:** check **Web history** only. Neat processes tab URLs, titles, last-used times and opening times locally for sorting and grouping. Chrome Web Store policy asks for local-only handling to be disclosed too. Leave every other category unchecked, and check all three certifications:

- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL:** https://github.com/francarraras/neat-tab-sorter/blob/master/PRIVACY.md

## Distribution

- **Payments:** Free of charge
- **Visibility:** Public
- **Distribution:** All regions
