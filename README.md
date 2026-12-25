<div align="center">

<img src="src/img/128.png" width="96" alt="">

# Neat Tab Sorter

**Your tabs, in your order, in one click. Fast, exact, and undoable.**

[![Tests](https://github.com/francarraras/neat-tab-sorter/actions/workflows/ci.yml/badge.svg)](https://github.com/francarraras/neat-tab-sorter/actions/workflows/ci.yml)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-0d9488)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Chrome-Manifest_V3-0d9488)](src/manifest.json)
[![No tracking](https://img.shields.io/badge/tracking-none-0d9488)](PRIVACY.md)

<img src="docs/preview.gif" width="800" alt="A messy Chrome window is sorted with one click. The toolbar icon's menu switches the default order to URL, Undo puts the tabs back, and Alt+Shift+S sorts again.">

</div>

## Why you'll like it

- **Your order, as the default.** Sort by title, URL, site, recent use or date opened. Pick one from the toolbar icon's right-click menu and every click and shortcut uses it from then on, synced across your computers.
- **Group by activity.** Turn on **Settings → Group tabs by activity** to create Chrome groups for related pages, such as a project's docs, issues and research across sites.
- **Fast.** It plans the whole window first, then moves only the tabs that are out of place. On a laptop, 150 shuffled tabs sort in about a tenth of a second, and sorting a window that's already sorted doesn't move a thing.
- **Reversible.** Groups keep their members, split views stay together and pinned tabs stay put by default. **Undo last sort** restores the previous order in an unchanged window, even after a second click that moved nothing.

## Sort orders

| Order | How tabs are arranged | Handy for |
| --- | --- | --- |
| **Title** | A to Z by page title. Unread counters like "(3) Inbox" are ignored. | Finding a page by name |
| **URL** | By address, ignoring `https://` and `www.` | Keeping each site's pages together |
| **Site (custom order)** | Each site's tabs side by side, without creating Chrome groups | Your own site order: drag a site's first tab, then sort |
| **Recently used** | Most recently used first | Getting back to what you were doing |
| **Date opened** | Newest tabs first, even if you revisit an older tab | Finding the tabs you just opened |

**Date opened** uses only the openings Neat sees in this browser session. Tabs with unknown dates, including tabs restored from a previous session, come last in their existing order. Restarting the browser or reloading the extension clears the dates.

Text sorts compare numbers naturally and ignore upper and lower case. Tab groups always stay intact and come first, ordered by name (number them to choose: "1. Work", "2. Trip", "10. Later"), or in your own order if you prefer.

| To... | Do this |
| --- | --- |
| Sort the current window | Click the toolbar icon, or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd> |
| See what a sort did | The icon shows how many tabs were grouped, otherwise how many moved (✓ for no change). Hover for details |
| Undo the last sort | Choose **Undo last sort** in Settings or the icon's right-click menu (or give it a shortcut) |
| Change your default order | Right-click the icon and pick an order (it sorts right away), or open the settings |
| Change the shortcuts | Go to `chrome://extensions/shortcuts` |

## Activity groups

Settings save without moving tabs. **Sort this window** changes the order. Turn on **Group tabs by activity** and the button becomes **Sort and group this window**. The result explains what changed or why no new group formed. Common sign-in and error messages alone don't identify a project.

Off by default. Neat looks for distinctive names or phrases in tab titles on different sites. For example, “North Star docs” and “North Star benchmarks” can go into **Topic 1**, while pages about coral reefs go into **Topic 2**. A page matching both stays loose. Matching runs locally. Neat numbers these groups instead of copying words from your tabs into names that Chrome may sync.

For other tabs, Neat recognizes **Travel**, **Shopping**, **Development** and **Social**. A new group needs at least two clear matches. Two posts on X, for example, can start **Social** even if you have no other sites open. The result names the groups that got tabs. Pinned tabs, split views and existing group members are never pulled into another group.

Later sorts can add a single match to a group Neat created in that window during this browser session. Neat won't take over a handmade group with the same name. Rename, recolor or share a group to manage it yourself. Tabs you take out stay out in that window for the session. **Undo last sort** reverses that sort's additions to groups Neat still manages and restores the previous tab order.

## How it never misses

```mermaid
flowchart LR
    A[Read the window:<br>tabs, groups, split views] --> B[Plan the final order<br>with your default]
    B --> C[Keep the longest run<br>already in order]
    C --> D[Move only the others,<br>groups as whole blocks]
    D --> E{Does the window<br>match the plan?}
    E -- Yes --> F[Done, and Undo is saved]
    E -- "No: a tab was opened,<br>closed or dragged" --> A
```

Every test run replays thousands of random windows, with pinned tabs, tab groups and split views, against a model of Chrome's own tab-moving rules. It checks that no tab lands in the wrong group, no split view breaks, sorting twice changes nothing, and Undo restores the exact order. It also goes through every layout of small windows, opening and closing tabs at every step of a sort. Then the real extension is tested in Chromium.

## Screenshots

<table>
  <tr>
    <td><img src="store/screenshot-2-groups.png" alt="Tab groups stay intact and are ordered by name"></td>
    <td><img src="store/screenshot-3-menu.png" alt="The toolbar icon's right-click menu: Undo and sort orders"></td>
  </tr>
  <tr>
    <td><img src="store/screenshot-4-settings.png" alt="The settings page"></td>
    <td><img src="store/screenshot-5-settings-dark.png" alt="The settings page in dark mode"></td>
  </tr>
</table>

## Install

- **Chrome Web Store:** coming soon.
- **From source:** download or clone this repository, open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the `src` folder.

It works in Chrome and in other Chromium browsers, such as Edge and Brave. The User Guide, linked from the settings page, explains every option.

## Privacy

Matching happens locally. No data collection, network requests, ads or remote code. Chrome may save and sync native groups according to your browser settings. See the [privacy policy](PRIVACY.md).

## Contributing

Bug reports, ideas and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains how the project is organized and how to run it; `npm test` needs nothing but Node.js 22.

## Credits and license

Neat Tab Sorter is based on [Simple Tab Sorter](https://github.com/pwhite2/simple-tab-sorter) by Peter White and was modified from it in 2026. Both are free software under the [GNU General Public License v3](LICENSE).
