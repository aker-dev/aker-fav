# CLAUDE.md

Guidance for Claude Code when working in this repository.

## Project

**Favorites** — a VS Code extension to bookmark files and folders and reach them from a
dedicated Favorites view (Activity Bar) and an Explorer section. TypeScript, bundled with esbuild.

## Commands

```bash
npm install          # install dependencies
npm run build        # bundle to dist/extension.js (esbuild)
npm run watch        # rebuild on change
npm run check-types  # type-check only (tsc --noEmit)
npm run package      # produce a .vsix (@vscode/vsce)
```

Press **F5** with this folder open as the workspace root to launch the Extension Development Host.

## Architecture (`src/`)

- **`extension.ts`** — `activate()`: builds the store, the `FavoritesService`, the tree provider
  (registered as two views), the decoration provider and the commands; wires config/file watchers.
- **`model.ts`** — the `Favorite` type and path helpers (`toUri`, `fromUri`, `keyOf`, `labelOf`).
  Paths are stored relative to the owning workspace folder.
- **`store.ts`** — persistence: `WorkspaceStateStore` (local `workspaceState`) or `SharedFileStore`
  (`.vscode/favorites.json`, with a `FileSystemWatcher`). Selected by the `favorites.storage` setting.
- **`favoritesService.ts`** — single source of truth: in-memory list, CRUD, drag-and-drop
  reordering, persistence, and the `favorites.paths` context key.
- **`treeProvider.ts`** — `TreeDataProvider` + `TreeDragAndDropController` for the list.
- **`decorations.ts`** — `FileDecorationProvider` painting the ★ badge in the Explorer.
- **`commands.ts`** — all `favorites.*` command handlers.

## Conventions & gotchas

- **UI strings are English**; code identifiers are English.
- Menu `when` clauses use **`resourcePath in favorites.paths`** — the service publishes that
  context key (a map of fsPath/path) via `setContext` on every change. Keep it in sync.
- Tree items use a **non-file URI scheme `aker-fav-item:`** so the file-icon theme still resolves
  the icon by extension while file decorations (★ color, Git, Problems) do NOT tint the label.
  The decoration provider therefore ignores non-`file` schemes.
- The same provider backs **two views**: `favoritesView` (Activity Bar) and `favoritesExplorerView`
  (Explorer section). Menu contributions match both.
- Build artifacts (`dist/`, `*.vsix`) are git-ignored.

## Targets

VS Code engine `^1.85.0`; bundles for Node 18 (CommonJS, `vscode` external).
