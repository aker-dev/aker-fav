import * as vscode from 'vscode';
import { registerCommands } from './commands';
import { FavoritesDecorationProvider } from './decorations';
import { FavoritesService } from './favoritesService';
import { FavoritesStore, SharedFileStore, WorkspaceStateStore } from './store';
import { FavoritesTreeProvider } from './treeProvider';

function createStore(context: vscode.ExtensionContext): FavoritesStore {
  const config = vscode.workspace.getConfiguration('favorites');
  const mode = config.get<string>('storage', 'workspace');
  const folders = vscode.workspace.workspaceFolders;
  if (mode === 'sharedFile' && folders && folders.length > 0) {
    const rel = config.get<string>('sharedFilePath', '.vscode/favorites.json');
    return new SharedFileStore(folders[0], rel);
  }
  return new WorkspaceStateStore(context.workspaceState);
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  const service = new FavoritesService(createStore(context));
  await service.initialize();

  const treeProvider = new FavoritesTreeProvider(service);
  const treeViewOptions: vscode.TreeViewOptions<import('./model').Favorite> = {
    treeDataProvider: treeProvider,
    dragAndDropController: treeProvider,
    showCollapseAll: false,
    canSelectMany: true,
  };
  // Same provider shown in two places: a dedicated Activity Bar view and an Explorer section.
  const activityView = vscode.window.createTreeView('favoritesView', treeViewOptions);
  const explorerView = vscode.window.createTreeView('favoritesExplorerView', treeViewOptions);

  const decorations = new FavoritesDecorationProvider(service);

  context.subscriptions.push(
    service,
    activityView,
    explorerView,
    vscode.window.registerFileDecorationProvider(decorations),
    ...registerCommands(service),
    vscode.workspace.onDidChangeConfiguration(async (e) => {
      if (
        e.affectsConfiguration('favorites.storage') ||
        e.affectsConfiguration('favorites.sharedFilePath')
      ) {
        const current = service.getAll();
        await service.setStore(createStore(context), current);
      }
      if (e.affectsConfiguration('favorites.showBadge')) {
        decorations.setEnabled(
          vscode.workspace.getConfiguration('favorites').get<boolean>('showBadge', true),
        );
      }
    }),
    // Re-evaluate "missing" state and badges when files change on disk.
    vscode.workspace.onDidCreateFiles(() => service.refresh()),
    vscode.workspace.onDidDeleteFiles(() => service.refresh()),
    vscode.workspace.onDidRenameFiles(() => service.refresh()),
  );
}

export function deactivate(): void {
  // Nothing to clean up beyond context.subscriptions.
}
