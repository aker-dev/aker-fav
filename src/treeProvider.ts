import * as vscode from 'vscode';
import { Favorite, keyOf, labelOf, toUri } from './model';
import { FavoritesService } from './favoritesService';

const MIME = 'application/vnd.code.tree.akerfavoritesview';
const URI_LIST = 'text/uri-list';

/** Provides the Favorites tree and handles drag & drop. */
export class FavoritesTreeProvider
  implements vscode.TreeDataProvider<Favorite>, vscode.TreeDragAndDropController<Favorite>
{
  readonly dropMimeTypes = [MIME, URI_LIST];
  readonly dragMimeTypes = [MIME, URI_LIST];

  private readonly _onDidChangeTreeData = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  constructor(private readonly service: FavoritesService) {
    service.onDidChange(() => this._onDidChangeTreeData.fire());
  }

  getChildren(element?: Favorite): Favorite[] {
    // Flat list: only top-level items.
    return element ? [] : this.service.getAll();
  }

  async getTreeItem(fav: Favorite): Promise<vscode.TreeItem> {
    const uri = toUri(fav);
    const item = new vscode.TreeItem(labelOf(fav), vscode.TreeItemCollapsibleState.None);
    item.description = fav.path; // greyed full path on the right
    item.tooltip = uri?.fsPath ?? fav.path; // absolute path on hover
    item.contextValue = 'favorite';

    const missing = !uri || !(await exists(uri));
    if (missing) {
      item.iconPath = new vscode.ThemeIcon('warning');
      item.contextValue = 'favorite.missing';
      item.description = `${fav.path} • not found`;
      item.tooltip = `Not found: ${fav.path}`;
    } else if (fav.type === 'folder') {
      item.iconPath = vscode.ThemeIcon.Folder;
    } else {
      // Keep the file-type icon (resolved by extension) but use a non-file scheme so that file
      // decorations (our ★ color, Git status, Problems) do NOT tint the label inside this view.
      item.resourceUri = uri!.with({ scheme: 'aker-fav-item' });
    }

    item.command = {
      command: 'akerFavorites.open',
      title: 'Open',
      arguments: [fav],
    };
    return item;
  }

  // --- Drag & drop: reorder favorites, add from the Explorer, open in the editor ---

  handleDrag(source: readonly Favorite[], dataTransfer: vscode.DataTransfer): void {
    dataTransfer.set(MIME, new vscode.DataTransferItem(source.map(keyOf)));
    const uris = source.map(toUri).filter((uri) => uri !== undefined);
    dataTransfer.set(URI_LIST, new vscode.DataTransferItem(uris.join('\r\n')));
  }

  async handleDrop(
    target: Favorite | undefined,
    dataTransfer: vscode.DataTransfer,
  ): Promise<void> {
    // Our own drags carry both types: the internal one means "reorder".
    const keys: unknown = dataTransfer.get(MIME)?.value;
    if (Array.isArray(keys)) {
      const dragged = this.service.getAll().filter((f) => keys.includes(keyOf(f)));
      await this.service.move(dragged, target);
      return;
    }
    const list = await dataTransfer.get(URI_LIST)?.asString();
    if (!list) {
      return;
    }
    const { rejected } = await this.service.addUris(parseUriList(list), target);
    if (rejected > 0) {
      void vscode.window.showInformationMessage(
        'Only files and folders inside the workspace can be added to Favorites.',
      );
    }
  }
}

/** Parse a `text/uri-list` payload: one URI per line, `#` lines are comments. */
function parseUriList(list: string): vscode.Uri[] {
  return list
    .split(/\r?\n/)
    .filter((line) => line && !line.startsWith('#'))
    .map((line) => vscode.Uri.parse(line));
}

async function exists(uri: vscode.Uri): Promise<boolean> {
  try {
    await vscode.workspace.fs.stat(uri);
    return true;
  } catch {
    return false;
  }
}
