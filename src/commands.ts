import * as path from 'path';
import * as vscode from 'vscode';
import { Favorite, isFavorite, labelOf, toUri } from './model';
import { FavoritesService } from './favoritesService';
import { sharedFileUri } from './store';

/** Resolve target URIs from an Explorer / editor-title invocation, falling back to the active editor. */
function collectUris(arg?: unknown, uris?: vscode.Uri[]): vscode.Uri[] {
  if (uris && uris.length > 0) {
    return uris;
  }
  if (arg instanceof vscode.Uri) {
    return [arg];
  }
  const active = vscode.window.activeTextEditor?.document.uri;
  return active ? [active] : [];
}

/** Open a file, or reveal a folder in the Explorer. */
async function openFavorite(fav: Favorite): Promise<void> {
  const uri = toUri(fav);
  if (!uri) {
    return;
  }
  try {
    const stat = await vscode.workspace.fs.stat(uri);
    const isFolder = stat.type & vscode.FileType.Directory;
    await vscode.commands.executeCommand(isFolder ? 'revealInExplorer' : 'vscode.open', uri);
  } catch {
    void vscode.window.showWarningMessage(`Favorite not found: ${fav.path}`);
  }
}

export function registerCommands(service: FavoritesService): vscode.Disposable[] {
  const add = vscode.commands.registerCommand(
    'akerFavorites.add',
    async (arg?: vscode.Uri, uris?: vscode.Uri[]) => {
      const targets = collectUris(arg, uris);
      if (targets.length === 0) {
        void vscode.window.showInformationMessage('Select a file or folder to add to Favorites.');
        return;
      }
      const { added, duplicates, rejected } = await service.addUris(targets);
      if (rejected > 0) {
        void vscode.window.showInformationMessage(
          'Only files and folders inside the workspace can be added to Favorites.',
        );
      } else if (added === 0 && duplicates > 0) {
        void vscode.window.showInformationMessage('Already in Favorites.');
      }
    },
  );

  const remove = vscode.commands.registerCommand(
    'akerFavorites.remove',
    // The second argument holds the whole selection: favorites in our views, URIs in the Explorer.
    async (arg?: Favorite | vscode.Uri, selection?: (Favorite | vscode.Uri)[]) => {
      if (isFavorite(arg)) {
        const selected = Array.isArray(selection) ? selection.filter(isFavorite) : [];
        await service.remove(selected.length > 0 ? selected : [arg]);
        return;
      }
      await service.removeByUris(collectUris(arg, selection as vscode.Uri[] | undefined));
    },
  );

  const rename = vscode.commands.registerCommand('akerFavorites.rename', async (fav?: Favorite) => {
    if (!isFavorite(fav)) {
      return;
    }
    const input = await vscode.window.showInputBox({
      title: 'Rename Favorite',
      prompt: 'Enter a display name (leave empty to reset to the file name).',
      value: fav.alias ?? '',
      placeHolder: path.basename(fav.path),
    });
    if (input === undefined) {
      return; // cancelled
    }
    await service.rename(fav, input);
  });

  const open = vscode.commands.registerCommand('akerFavorites.open', async (fav?: Favorite) => {
    if (isFavorite(fav)) {
      await openFavorite(fav);
    }
  });

  const goTo = vscode.commands.registerCommand('akerFavorites.goTo', async () => {
    const favorites = service.getAll();
    if (favorites.length === 0) {
      void vscode.window.showInformationMessage('No favorites yet.');
      return;
    }
    const picked = await vscode.window.showQuickPick(
      favorites.map((fav) => ({
        label: `$(${fav.type === 'folder' ? 'folder' : 'file'}) ${labelOf(fav)}`,
        description: fav.path,
        fav,
      })),
      { placeHolder: 'Go to favorite', matchOnDescription: true },
    );
    if (picked) {
      await openFavorite(picked.fav);
    }
  });

  const reveal = vscode.commands.registerCommand(
    'akerFavorites.revealInExplorer',
    async (fav?: Favorite) => {
      if (!isFavorite(fav)) {
        return;
      }
      const uri = toUri(fav);
      if (uri) {
        await vscode.commands.executeCommand('revealInExplorer', uri);
      }
    },
  );

  const copyPath = vscode.commands.registerCommand('akerFavorites.copyPath', async (fav?: Favorite) => {
    if (!isFavorite(fav)) {
      return;
    }
    const uri = toUri(fav);
    await vscode.env.clipboard.writeText(uri?.fsPath ?? fav.path);
  });

  const clearAll = vscode.commands.registerCommand('akerFavorites.clearAll', async () => {
    if (service.getAll().length === 0) {
      return;
    }
    const choice = await vscode.window.showWarningMessage(
      'Remove all favorites?',
      { modal: true },
      'Remove All',
    );
    if (choice === 'Remove All') {
      await service.clearAll();
    }
  });

  const openStorageFile = vscode.commands.registerCommand('akerFavorites.openStorageFile', async () => {
    const uri = sharedFileUri();
    if (!uri) {
      void vscode.window.showInformationMessage('No workspace folder is open.');
      return;
    }
    try {
      await vscode.workspace.fs.stat(uri);
    } catch {
      void vscode.window.showInformationMessage('The favorites file does not exist yet.');
      return;
    }
    await vscode.commands.executeCommand('vscode.open', uri);
  });

  return [add, remove, rename, open, goTo, reveal, copyPath, clearAll, openStorageFile];
}
