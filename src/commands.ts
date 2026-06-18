import * as path from 'path';
import * as vscode from 'vscode';
import { Favorite, toUri } from './model';
import { FavoritesService } from './favoritesService';
import { sharedFileUri } from './store';

function isFavorite(x: unknown): x is Favorite {
  return (
    !!x &&
    typeof x === 'object' &&
    !(x instanceof vscode.Uri) &&
    typeof (x as Favorite).path === 'string' &&
    ((x as Favorite).type === 'file' || (x as Favorite).type === 'folder')
  );
}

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

export function registerCommands(service: FavoritesService): vscode.Disposable[] {
  const add = vscode.commands.registerCommand(
    'favorites.add',
    async (arg?: vscode.Uri, uris?: vscode.Uri[]) => {
      const targets = collectUris(arg, uris);
      if (targets.length === 0) {
        void vscode.window.showInformationMessage('Select a file or folder to add to Favorites.');
        return;
      }
      const added = await service.addUris(targets);
      if (added === 0) {
        void vscode.window.showInformationMessage('Already in Favorites.');
      }
    },
  );

  const remove = vscode.commands.registerCommand(
    'favorites.remove',
    async (arg?: Favorite | vscode.Uri, uris?: vscode.Uri[]) => {
      if (isFavorite(arg)) {
        await service.remove(arg);
        return;
      }
      const targets = collectUris(arg, uris);
      for (const uri of targets) {
        await service.removeByUri(uri);
      }
    },
  );

  const rename = vscode.commands.registerCommand('favorites.rename', async (fav?: Favorite) => {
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

  const open = vscode.commands.registerCommand('favorites.open', async (fav?: Favorite) => {
    if (!isFavorite(fav)) {
      return;
    }
    const uri = toUri(fav);
    if (!uri) {
      return;
    }
    try {
      const stat = await vscode.workspace.fs.stat(uri);
      if (stat.type === vscode.FileType.Directory) {
        await vscode.commands.executeCommand('revealInExplorer', uri);
      } else {
        await vscode.commands.executeCommand('vscode.open', uri);
      }
    } catch {
      void vscode.window.showWarningMessage(`Favorite not found: ${fav.path}`);
    }
  });

  const reveal = vscode.commands.registerCommand(
    'favorites.revealInExplorer',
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

  const copyPath = vscode.commands.registerCommand('favorites.copyPath', async (fav?: Favorite) => {
    if (!isFavorite(fav)) {
      return;
    }
    const uri = toUri(fav);
    await vscode.env.clipboard.writeText(uri?.fsPath ?? fav.path);
  });

  const clearAll = vscode.commands.registerCommand('favorites.clearAll', async () => {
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

  const openStorageFile = vscode.commands.registerCommand('favorites.openStorageFile', async () => {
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

  return [add, remove, rename, open, reveal, copyPath, clearAll, openStorageFile];
}
