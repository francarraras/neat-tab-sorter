# Changelog

All notable changes to Neat Tab Sorter. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [semantic versioning](https://semver.org).

## [Unreleased]

**1.2.0 candidate**

### Changed

- Allow sorting on each device in the User Guide or Settings. Turning it off clears Undo, group history and opening times without rearranging tabs.
- Requires Chrome 121 or newer so **Recently used** has real last-used times.

### Added

- Enable **Remember opening times on this device** to use **Date opened**. Newest tabs come first, unknown dates last. Turning it off clears the times. Synced preferences cannot turn it on.
- Turn on **Group tabs by activity** to group matching pages when you sort. Open **Categories** to see 24 built-in categories or add your own by site or title phrase. Your rules stay on this device. Chrome may sync the group names you choose.
- Undo reverses the last sort's additions without taking over handmade groups.
- Separate projects and topics across sites when grouping by activity. Neat looks for shared names or phrases in tab titles and uses numbered groups such as **Topic 1** so the names don't reveal what you're working on.
- Group social tabs under **Social**, even if they're all on X. Settings and the toolbar tooltip summarize the groups that got tabs.
- Sort or undo directly in Settings. See when a preference was only saved, whether sorting will create Chrome groups, and why tabs stayed ungrouped.

### Fixed

- Unrelated sign-in and error pages could form a topic just because they shared a generic title.

## [1.1.1] - 2026-12-22

### Fixed

- Opening or closing a tab while a sort was running could leave another tab in the wrong tab group, and Undo didn't take it back out. Sorting now stops as soon as the window changes, plans again, and puts back any tab that landed in the wrong group.

## [1.1.0] - 2026-10-15

### Added

- After each sort, the toolbar icon briefly shows how many tabs moved, or ✓ when the window was already in order. Its tooltip has the details, such as "Moved 7 of 42 tabs in 40 ms", and a reminder that right-clicking undoes the sort.
- Undo shows what it did too, and says when there's nothing to undo.

## [1.0.0] - 2026-10-15

First release of Neat Tab Sorter, based on Simple Tab Sorter 0.4.2 by Peter White.

### Added

- Undo the last sort, from the toolbar icon's right-click menu or with a shortcut you assign.
- Sort with <kbd>Alt</kbd>+<kbd>Shift</kbd>+<kbd>S</kbd>.
- Pick a sort order from the toolbar icon's right-click menu: it sorts right away and becomes the default.
- "Recently used" sort order.
- Settings to keep your own tab group order, and to leave the tabs inside groups alone.
- Natural number order ("Issue #2" before "Issue #19"), case-insensitive sorting, and titles' unread counters ignored.
- Split views are never pulled apart.
- Tabs suspended by any Great Suspender fork are recognized automatically.

### Changed

- A new sorting engine plans the whole window and moves only the tabs that are out of place. It checks the result, and re-plans if the window changes mid-sort.
- Clicking the toolbar icon sorts straight away, with no popup.
- New settings pages that save automatically and follow the system's dark mode, without jQuery or Bootstrap.

### Fixed

- Tabs could fall out of their groups, and repeated sorts could give different results.
- The settings page and the sorter disagreed on the default for "Preserve order within groups".
- Long addresses containing `uri=` could be mistaken for suspended tabs.
- The toolbar icon wasn't set from the manifest.
