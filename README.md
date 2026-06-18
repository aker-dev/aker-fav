# Favorites

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Release](https://img.shields.io/github/v/release/aker-dev/aker-fav?sort=semver)](https://github.com/aker-dev/aker-fav/releases)
![VS Code](https://img.shields.io/badge/VS%20Code-%5E1.85-blue)

A VS Code extension to bookmark **files and folders** and reach them from a **Favorites**
view — available both as a dedicated Activity Bar view and as a section in the Explorer
sidebar (like "Open Editors"). Drag its header to the top of the Explorer to place it above
the file tree.

## Features

- **Add / remove favorites** from the Explorer right-click menu, or with the ★ button in the
  editor title bar (toggles for the current file).
- **★ badge** on favorited files and folders in the Explorer.
- **Favorites view** showing each item with its **full path** greyed out on the right.
- **Rename** a favorite to a custom display name (alias) — the file on disk is never touched.
- **Drag & drop** to reorder favorites.
- Click a favorite to **open the file** or **reveal the folder** in the Explorer.
- Missing files are shown greyed out with a warning icon (never auto-removed).

## Storage

Configurable via the `favorites.storage` setting:

- `workspace` (default) — stored locally in the workspace state, private to you.
- `sharedFile` — stored in a committable `.vscode/favorites.json` file (path configurable via
  `favorites.sharedFilePath`) so favorites can be shared with your team through git.

Other settings:

- `favorites.showBadge` — toggle the ★ Explorer badge (default `true`).

## Development

```bash
npm install
npm run build       # bundle with esbuild → dist/extension.js
npm run watch       # rebuild on change
npm run check-types # type-check only
```

Press **F5** in VS Code to launch an Extension Development Host with the extension loaded.

To package a `.vsix`:

```bash
npm run package
```
