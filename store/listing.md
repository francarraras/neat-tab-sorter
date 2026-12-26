# Chrome Web Store listing

English copy for the **1.2.0 candidate** (`dist/neat-tab-sorter-v1.2.0.zip`). Resolve the [submission blockers](../PUBLISHING.md#before-submission) before submitting.

## Store listing

- **Name:** Neat Tab Sorter
- **Summary** (from the manifest): Sort tabs in this window by title, site or URL in one click. Keep groups together and undo the last sort.
- **Category:** Functionality & UI ([Chrome lists tab managers here](https://developer.chrome.com/docs/webstore/best-practices#choose-category-well))
- **Language:** English
- **Minimum version:** Chrome 121

**Description**

```text
Click the Neat Tab Sorter toolbar icon to sort just this window. Changed your mind? Right-click the icon and choose “Undo last sort”.

Before your first sort
Review the User Guide at installation or open Settings. Sorting and Undo are off until you check “Allow local sorting on this device”. After that, one click sorts your tabs without closing, reloading or unpinning them.

Neat uses this window’s tab titles, URLs, last-used times and group names on your device to sort and optionally group tabs. It keeps IDs, tab order and group details in session memory for Undo and grouping. It doesn’t save page titles, URLs or last-used times. No ads, analytics or network requests by Neat. Your browser may sync sorting preferences and native tab groups, but not your consent or Neat’s session records.

Date opened is optional and off by default. In Settings, “Remember opening times on this device” lets Neat record each new tab’s ID and observed opening time in memory across windows, even when you sort another way. Closing a tab removes its time. Turn this off to clear the times without losing Undo. Turning off local sorting clears both, plus Neat’s group history.

Choose an order
• Title: “Episode 2” before “Episode 10”, ignoring unread counts like “(3)”.
• URL: sort by address, ignoring the protocol and a leading “www.”.
• Site (custom order): put pages from each site side by side. Drag a site’s first tab into place before sorting to choose the site order.
• Recently used: most recently active tabs first.
• Date opened: newest first. Tabs with unknown dates, including tabs already open when you opt in, come last.

Choose an order in Settings to save it, or right-click the icon to sort now and make that order the default. Choosing or syncing an order never enables either privacy setting. If Date opened syncs here while opening times are off, Neat uses URL instead.

Keep your groups together
Leave pinned tabs alone by default, keep split views together and choose whether to sort inside groups. Site order alone creates no groups. Turn on “Group tabs by activity” to bring related tabs together across sites. A new group needs at least two clear matches.

Open Categories to see 24 built-ins, from Travel to Design, or add your own by site or title phrase. Your rules take priority and stay on this device until you remove them or uninstall Neat. Chrome may sync the resulting groups, including your chosen names.

One Undo per window
Undo restores the previous order of remaining tabs and reverses the last sort’s additions to groups Neat still manages. Sorting again when nothing changes keeps that Undo. Closing the window clears its Undo. Restarting the browser or disabling, reloading or updating Neat clears all session records. Undo can’t reopen closed tabs.

For Google Chrome™ 121 or later. Free and open source under the GNU GPL v3.
Source: https://github.com/francarraras/neat-tab-sorter
Based on Simple Tab Sorter by Peter White.
Google Chrome is a trademark of Google LLC. Use of this trademark is subject to Google Permissions.
```

**Additional fields**

- **Homepage URL:** https://github.com/francarraras/neat-tab-sorter
- **Support URL:** https://github.com/francarraras/neat-tab-sorter/issues
- **Mature content:** No

### Graphic assets

Use these five **1280×800 screenshots** from `store/` in this order:

1. `screenshot-1-sort.png` — sort this window.
2. `screenshot-3-menu.png` — find Undo last sort and the sort orders.
3. `screenshot-2-groups.png` — existing groups keep their members.
4. `screenshot-4-settings.png` — Settings.
5. `screenshot-5-result.png` — actual Settings feedback after grouping four tabs into Travel and Weather.

`screenshot-5-settings-dark.png` shows Categories in dark mode. It's an alternate, not a sixth upload. The first three images are illustrations; the last two are captures of the extension.

| Field | File |
| --- | --- |
| Store icon (128×128) | `icon-128.png` |
| Small promo tile (440×280) | `promo-small-440x280.png` |
| Marquee promo tile (1400×560) | `promo-marquee-1400x560.png` |
| Promo video (optional) | Leave blank unless an authorized YouTube URL for `demo-video.mp4` is available. |

## Privacy practices

**Privacy policy URL:** https://github.com/francarraras/neat-tab-sorter/blob/master/PRIVACY.md

**Single purpose description**

```text
Organize the open tabs in the current window on request. Neat sorts them by the chosen order, optionally groups related tabs, and lets the user undo that window’s last change.
```

**Permission justifications**

- **tabs:**
  ```text
  Neat needs the titles and URLs (including pending URLs) of all tabs in the chosen window, not just the active tab, to sort and match related tabs. Recently used uses Chrome’s last-active times. Only with separate permission in Settings, Neat checks a new tab for an existing URL and an opener to avoid dating restored pages as new. It does not read the browser’s history database.
  ```
- **tabGroups:**
  ```text
  Neat reads group names and IDs to order and move groups as units. It names and colors new activity groups and checks group identity, name, color and sharing status before adding tabs again or reversing its own additions.
  ```
- **storage:**
  ```text
  chrome.storage.local keeps the two consent choices and any category names, sites and title phrases you enter on this device. chrome.storage.sync holds ordinary sorting preferences. chrome.storage.session holds window, tab and group IDs, order, placements and group labels and colors for Undo and grouping. Only after a separate opt-in does it also keep new tab IDs with observed opening times. Session records never sync.
  ```
- **contextMenus:**
  ```text
  Adds Undo last sort and five sort orders to the extension icon’s right-click menu. Date opened stays disabled until the user enables Remember opening times on this device.
  ```

**Remote code:** No. The extension runs only code included in the package.

**Data usage and certifications — publisher review required.** [Local processing counts](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq). The [Privacy practices form](https://developer.chrome.com/docs/webstore/cws-dashboard-privacy) illustrates **Web history** with URLs, titles and visit times. Compare that definition with open-tab addresses, titles, last-active times and optional opening times. Review the current **User activity** and **Website content** definitions too: Neat observes tab events and uses titles and group names, not page bodies, keystrokes or clicks on websites. Include session IDs, group records, preferences and browser sync in the review. These are facts for completing the current form, not preselected answers. Certify only statements the publisher has verified against the package and [privacy policy](../PRIVACY.md).

## Distribution

Proposed [distribution](https://developer.chrome.com/docs/webstore/cws-dashboard-distribution): free of charge, public, all regions. Confirm with the publisher before submission.
