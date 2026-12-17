import * as vscode from 'vscode';
import { Favorite, isFavorite } from './model';

/** Thrown when the shared file exists but cannot be read; it must not be overwritten. */
export class InvalidStoreError extends Error {
  constructor(readonly uri: vscode.Uri) {
    super(`Invalid favorites file: ${uri.fsPath}`);
  }
}

/** Persistence backend for the list of favorites. */
export interface FavoritesStore {
  /** Load the list; throws when stored data exists but is unreadable. */
  load(): Promise<Favorite[]>;
  save(favorites: Favorite[]): Promise<void>;
  /** Optional watcher for external changes; returns a disposable or undefined. */
  watch?(onChange: () => void): vscode.Disposable | undefined;
}

const WORKSPACE_KEY = 'favorites.items';

/** Stores favorites locally in the workspace state (private to the user). */
export class WorkspaceStateStore implements FavoritesStore {
  constructor(private readonly memento: vscode.Memento) {}

  async load(): Promise<Favorite[]> {
    return this.memento.get<Favorite[]>(WORKSPACE_KEY, []);
  }

  async save(favorites: Favorite[]): Promise<void> {
    await this.memento.update(WORKSPACE_KEY, favorites);
  }
}

interface FavoritesFile {
  version: number;
  favorites: Favorite[];
}

/** Stores favorites in a shared, committable JSON file inside a workspace folder. */
export class SharedFileStore implements FavoritesStore {
  private readonly fileUri: vscode.Uri;

  constructor(
    private readonly folder: vscode.WorkspaceFolder,
    private readonly relativePath: string,
  ) {
    this.fileUri = vscode.Uri.joinPath(folder.uri, ...relativePath.split('/'));
  }

  async load(): Promise<Favorite[]> {
    let text: string;
    try {
      text = Buffer.from(await vscode.workspace.fs.readFile(this.fileUri)).toString('utf8');
    } catch (err) {
      if (err instanceof vscode.FileSystemError && err.code === 'FileNotFound') {
        return [];
      }
      throw new InvalidStoreError(this.fileUri);
    }
    if (!text.trim()) {
      return [];
    }
    let data: Partial<FavoritesFile> | null;
    try {
      data = JSON.parse(text) as Partial<FavoritesFile> | null;
    } catch {
      throw new InvalidStoreError(this.fileUri);
    }
    if (!Array.isArray(data?.favorites) || !data.favorites.every(isFavorite)) {
      throw new InvalidStoreError(this.fileUri);
    }
    return data.favorites;
  }

  async save(favorites: Favorite[]): Promise<void> {
    const data: FavoritesFile = { version: 1, favorites };
    const text = JSON.stringify(data, null, 2) + '\n';
    const dir = vscode.Uri.joinPath(this.fileUri, '..');
    await vscode.workspace.fs.createDirectory(dir);
    await vscode.workspace.fs.writeFile(this.fileUri, Buffer.from(text, 'utf8'));
  }

  watch(onChange: () => void): vscode.Disposable {
    const pattern = new vscode.RelativePattern(this.folder, this.relativePath);
    const watcher = vscode.workspace.createFileSystemWatcher(pattern);
    watcher.onDidChange(() => onChange());
    watcher.onDidCreate(() => onChange());
    watcher.onDidDelete(() => onChange());
    return watcher;
  }
}

/** Resolve the shared favorites file URI from configuration, if a workspace is open. */
export function sharedFileUri(): vscode.Uri | undefined {
  const folders = vscode.workspace.workspaceFolders;
  if (!folders || folders.length === 0) {
    return undefined;
  }
  const rel = vscode.workspace
    .getConfiguration('akerFavorites')
    .get<string>('sharedFilePath', '.vscode/favorites.json');
  return vscode.Uri.joinPath(folders[0].uri, ...rel.split('/'));
}
