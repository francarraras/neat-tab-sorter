<div align="center">

<img src="src/img/128.png" width="96" alt="">

# Neat Tab Sorter

**Sort this window in one click. Keep every page open. Undo the last sort.**

[![Tests](https://github.com/francarraras/neat-tab-sorter/actions/workflows/ci.yml/badge.svg)](https://github.com/francarraras/neat-tab-sorter/actions/workflows/ci.yml)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-0d9488)](LICENSE)
[![Manifest V3](https://img.shields.io/badge/Chrome-Manifest_V3-0d9488)](src/manifest.json)
[![No tracking](https://img.shields.io/badge/tracking-none-0d9488)](PRIVACY.md)

<img src="docs/preview.gif" width="800" alt="One click sorts a messy window without breaking up a group. Undo last sort restores the original order.">

</div>

## Why you'll like it

- **Your order, as the default.** Choose title, URL, site, recent use or date opened. Picking an order from the icon’s right-click menu sorts immediately and saves it for later clicks and shortcuts.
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

**Date opened** is off until you turn on **Remember opening times on this device** in Settings. Neat remembers new tabs’ IDs and opening times in memory from then on, even when sorting another way. Earlier and restored tabs come last in their existing order. Turning it off clears the dates without clearing Undo. If Date opened syncs to a device where observation is off, Neat uses URL there.

**Undo** applies to the last change in this window, not to closed tabs or a previous session. Closing the window clears its Undo. Restarting the browser, updating or reloading Neat clears both opening times and Undo.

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

Grouping is off by default. Open **Categories** under the checkbox to see all 24 built-ins or add your own. For instance, name a category **Garden** and enter `seed catalog, raised beds, garden.example`. A matching phrase in a title or a matching site (including its subdomains) is enough. Your categories take priority. A page matching two of yours stays loose. Editing or removing a rule doesn't change groups already in Chrome.

Neat recognizes specific sites and English title cues. **Email**, **Tasks** and **Calendar** can go into separate groups. So can **AI research**, **AI tools** and **AI billing**. A new group needs at least two clear matches. Two posts on X can start **Social** even on the same site. Pinned tabs, split views and existing group members are never pulled into another group.

For other pages, including general development and social tabs, Neat looks for distinctive project names or phrases on different sites. “North Star docs” and “North Star benchmarks” can go into **Topic 1**, while pages about coral reefs go into **Topic 2**. Neat doesn't copy words from your tabs into group names. The rules you enter stay on this device, but Chrome may sync the resulting groups, including the names you choose.

Later sorts can add a single match to a group Neat created in that window during this browser session. Neat won't take over a handmade group with the same name. Rename, recolor or share a group to manage it yourself. Tabs you take out stay out in that window for the session. **Undo last sort** reverses that sort's additions to groups Neat still manages and restores the previous tab order.

## How sorting works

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
    <td><img src="store/screenshot-5-result.png" alt="Settings reports four tabs grouped into Travel and Weather, with one left ungrouped"></td>
  </tr>
</table>

## Install

Neat 1.2 requires **Chrome 121 or newer**. Earlier versions don’t provide [last-used times](https://developer.chrome.com/docs/extensions/reference/api/tabs#type-Tab). There’s no Neat Web Store listing yet.

1. Download and unzip `neat-tab-sorter-build` from a passing [CI run](https://github.com/francarraras/neat-tab-sorter/actions/workflows/ci.yml), or clone this repository. For the licensed package, run `npm run package` in the clone and compare its SHA-256 with the browser test log.
2. In `chrome://extensions`, turn on **Developer mode**, click **Load unpacked** and choose the extracted folder (or `src/` in a clone).
3. Read the data use notice in the User Guide or Settings. Choose **Allow local sorting on this device** to enable sorting. Then click the toolbar icon or press <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>.

## Privacy

With your agreement, Neat uses the current window’s tab titles, addresses, last-used times and group names on this device. It keeps IDs, tab order and group details in memory for Undo and grouping. Both privacy choices are local, off by default and reversible in Settings. Turning off local sorting clears that session data. Neat makes no network requests. Chrome may sync preferences and native groups. See the [privacy policy](PRIVACY.md).

## Contributing

Bug reports, ideas and pull requests are welcome. [CONTRIBUTING.md](CONTRIBUTING.md) explains how the project is organized and how to run it; `npm test` needs nothing but Node.js 22.

## Credits and license

Neat Tab Sorter is based on [Simple Tab Sorter](https://github.com/pwhite2/simple-tab-sorter) by Peter White and was modified from it in 2026. Both are free software under the [GNU General Public License v3](LICENSE).
