# Changelog

## 1.1.0

First release on the Visual Studio Marketplace, under the name **AKER Favorites**.

### Added

- **Go to Favorite** command to open a favorite from the Command Palette.
- Favorites follow files and folders renamed or moved in VS Code.
- Drag files from the Explorer into the list, and favorites into the editor.
- Add or remove the current file from the Command Palette.
- Support for Restricted Mode.

### Fixed

- An invalid shared favorites file (e.g. after a merge conflict) is no longer overwritten.
- Removing several selected favorites now removes all of them.
- Adding a file from outside the workspace no longer says "Already in Favorites".
- The ★ button no longer appears on editors that are not files on disk.

### Changed

- The extension ID is now `aker-dev.aker-fav`, and settings and commands use the
  `akerFavorites.` prefix.

**Upgrading from 1.0.0:** favorites stored locally are not carried over. To keep them, in each
workspace:

1. With 1.0.0 still installed, set `favorites.storage` to `sharedFile`.
2. Uninstall 1.0.0 and install this version.
3. Set `akerFavorites.storage` to `sharedFile`. You can then switch back to `workspace`.

## 1.0.0 — 2026-06-18

First release, on GitHub.

- Add / remove favorites for **files and folders** from the Explorer context menu and from a
  ★ toggle in the editor title bar.
- Dedicated **Favorites view**, available both in the Activity Bar and as an **Explorer section**,
  showing each item with its full path.
- **Rename** favorites with a custom display name (alias) without touching the file on disk.
- **Drag & drop** reordering.
- **★ badge** on favorited files and folders in the Explorer.
- Click to **open the file** or **reveal the folder**; missing files are shown greyed out.
- Configurable **storage**: local workspace state or a shared, committable `.vscode/favorites.json` file.
