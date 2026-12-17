# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

**AKER Favorites** (`aker-dev.aker-fav`) — a VS Code extension to bookmark files and folders and reach them from a
dedicated Favorites view (Activity Bar) and an Explorer section. TypeScript, bundled with esbuild.

## Commands

```bash
npm install          # install dependencies
npm run build        # bundle to dist/extension.js (esbuild)
npm run watch        # rebuild on change
npm run check-types  # type-check only (tsc --noEmit)
npm test             # type-check, build, then run test/ in a real VS Code (@vscode/test-cli)
npm run package      # produce a .vsix (@vscode/vsce)
```

Press **F5** with this folder open as the workspace root to launch the Extension Development Host.

## Architecture (`src/`)

- **`extension.ts`** — `activate()`: builds the store, the `FavoritesService`, the tree provider
  (registered as two views), the decoration provider and the commands; wires config/file watchers.
- **`model.ts`** — the `Favorite` type and path helpers (`toUri`, `fromUri`, `keyOf`, `labelOf`).
  Paths are stored relative to the owning workspace folder.
- **`store.ts`** — persistence: `WorkspaceStateStore` (local `workspaceState`) or `SharedFileStore`
  (`.vscode/favorites.json`, with a `FileSystemWatcher`). Selected by the `akerFavorites.storage` setting.
- **`favoritesService.ts`** — single source of truth: in-memory list, CRUD, drag-and-drop
  reordering, following renames, persistence, and the `akerFavorites.paths` context key.
- **`treeProvider.ts`** — `TreeDataProvider` + `TreeDragAndDropController` for the list
  (reorder, drop from the Explorer, drag to the editor).
- **`decorations.ts`** — `FileDecorationProvider` painting the ★ badge in the Explorer.
- **`commands.ts`** — all `akerFavorites.*` command handlers.

## Conventions & gotchas

- **UI strings are English**; code identifiers are English.
- Menu `when` clauses use **`resourcePath in akerFavorites.paths`** — the service publishes that
  context key (a map of fsPath/path) via `setContext` on every change. Keep it in sync.
- Tree items use a **non-file URI scheme `aker-fav-item:`** so the file-icon theme still resolves
  the icon by extension while file decorations (★ color, Git, Problems) do NOT tint the label.
  The decoration provider therefore ignores non-`file` schemes.
- The same provider backs **two views**: `akerFavoritesView` (Activity Bar) and `akerFavoritesExplorerView`
  (Explorer section). Menu contributions match both.
- All contributed IDs use the **`akerFavorites`** prefix: other extensions already use `favorites.*`.
- `SharedFileStore.load()` **throws** on an invalid file. All list changes go through
  `FavoritesService.update()`, which re-reads the store first so such a file is never overwritten.
- Build artifacts (`dist/`, `out/`, `*.vsix`) are git-ignored.

## Targets

VS Code engine `^1.85.0`; bundles for Node 18 (CommonJS, `vscode` external).
