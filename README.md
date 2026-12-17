# AKER Favorites

Star the files and folders you use most, and reach them in one click. No groups, no clutter:
one simple list, always at hand.

![Favorited files carry a star in the Explorer and are listed in the Favorites section](images/explorer.png)

## Features

- **★ in the Explorer**: favorited files and folders carry a badge in the regular file tree.
- **Renames are followed**: rename or move a file, or one of its parent folders, in VS Code and
  your favorite still works.
- **Share with your team**: optionally keep the list in a `.vscode/favorites.json` file and
  commit it.
- **Go to Favorite**: open any favorite from the Command Palette, by name or path.
- **Drag & drop**: reorder the list, drop files in from the Explorer, or drag a favorite into
  the editor.
- **Custom names**: give a favorite a clearer label. The file on disk is never touched.

## Getting started

1. Right-click a file or folder in the Explorer and choose **Add to Favorites**, or click the ★
   button at the top right of an open file.
2. Find your favorites in the **Favorites** view of the Activity Bar, or in the **Favorites**
   section of the Explorer.

Clicking a file opens it; clicking a folder reveals it in the Explorer.

![Go to Favorite lists every favorite by name and path](images/go-to-favorite.png)

To open favorites from the keyboard, assign a shortcut to **AKER Favorites: Go to Favorite...**
(`akerFavorites.goTo`) in the Keyboard Shortcuts editor.

## Settings

| Setting | Default | Description |
| --- | --- | --- |
| `akerFavorites.storage` | `workspace` | `workspace` keeps favorites private to you. `sharedFile` stores them in a file you can commit. |
| `akerFavorites.sharedFilePath` | `.vscode/favorites.json` | Location of the shared file, relative to the first workspace folder. |
| `akerFavorites.showBadge` | `true` | Show the ★ badge in the Explorer. |

## Good to know

- Only files and folders inside the open workspace can be added.
- Renames made outside VS Code (terminal, `git mv`, Finder) are not followed. The favorite is
  shown as "not found" so you can remove it or add it again.
- If the shared file becomes invalid, for example after a merge conflict, it is left untouched
  until you fix it.

## Development

```bash
npm install
npm run watch       # rebuild on change
npm test            # type-check, build and run the tests in VS Code
npm run package     # produce a .vsix
```

Press **F5** in VS Code to launch an Extension Development Host. Issues and pull requests are
welcome on [GitHub](https://github.com/aker-dev/aker-fav).

## License

[MIT](LICENSE). Star icons from Google's [Material Icons](https://github.com/google/material-design-icons),
under the Apache License 2.0.
