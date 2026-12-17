import * as vscode from 'vscode';
import { Favorite, FavoriteType, fromUri, keyOf, toUri } from './model';
import { FavoritesStore, InvalidStoreError } from './store';

export interface AddResult {
  added: number;
  duplicates: number;
  /** Resources that could not be added: outside the workspace or unreadable. */
  rejected: number;
}

/**
 * Single source of truth for the favorites list. Owns the in-memory state,
 * persistence, the `akerFavorites.paths` context key (used by menu when-clauses)
 * and notifies the tree view / decorations on every change.
 */
export class FavoritesService implements vscode.Disposable {
  private items: Favorite[] = [];
  private store: FavoritesStore;
  private storeWatcher: vscode.Disposable | undefined;
  private pending: Promise<unknown> = Promise.resolve();

  private readonly _onDidChange = new vscode.EventEmitter<void>();
  readonly onDidChange = this._onDidChange.event;

  constructor(store: FavoritesStore) {
    this.store = store;
  }

  async initialize(): Promise<void> {
    await this.reload();
    this.attachWatcher();
  }

  /** Swap the backing store (e.g. on configuration change) and reload. */
  async setStore(store: FavoritesStore, migrateFrom?: Favorite[]): Promise<void> {
    this.storeWatcher?.dispose();
    this.storeWatcher = undefined;
    this.store = store;
    if (migrateFrom && migrateFrom.length > 0) {
      try {
        if ((await store.load()).length === 0) {
          await store.save(migrateFrom);
        }
      } catch {
        // Unreadable store: never write to it. reload() below reports the problem.
      }
    }
    await this.reload();
    this.attachWatcher();
  }

  getAll(): Favorite[] {
    return this.items;
  }

  /** Add resources, before `target` when given, otherwise at the end. */
  async addUris(uris: readonly vscode.Uri[], target?: Favorite): Promise<AddResult> {
    const result: AddResult = { added: 0, duplicates: 0, rejected: 0 };
    const candidates: Favorite[] = [];
    for (const uri of uris) {
      let type: FavoriteType;
      try {
        const stat = await vscode.workspace.fs.stat(uri);
        // FileType is a bitmask: a symlinked folder is Directory | SymbolicLink.
        type = stat.type & vscode.FileType.Directory ? 'folder' : 'file';
      } catch {
        result.rejected++;
        continue;
      }
      const fav = fromUri(uri, type);
      if (fav) {
        candidates.push(fav);
      } else {
        result.rejected++;
      }
    }

    await this.update((items) => {
      const keys = new Set(items.map(keyOf));
      const fresh: Favorite[] = [];
      for (const fav of candidates) {
        if (keys.has(keyOf(fav))) {
          result.duplicates++;
        } else {
          keys.add(keyOf(fav));
          fresh.push(fav);
        }
      }
      result.added = fresh.length;
      return fresh.length > 0 ? insertBefore(items, fresh, target) : items;
    });
    return result;
  }

  async remove(favorites: readonly Favorite[]): Promise<void> {
    const keys = new Set(favorites.map(keyOf));
    await this.removeWhere((f) => keys.has(keyOf(f)));
  }

  async removeByUris(uris: readonly vscode.Uri[]): Promise<void> {
    const paths = new Set(uris.map((u) => u.fsPath));
    await this.removeWhere((f) => {
      const uri = toUri(f);
      return !!uri && paths.has(uri.fsPath);
    });
  }

  async rename(fav: Favorite, alias: string): Promise<void> {
    const trimmed = alias.trim();
    await this.update((items) =>
      items.map((f) => (keyOf(f) === keyOf(fav) ? { ...f, alias: trimmed || undefined } : f)),
    );
  }

  /** Reorder: move the dragged favorites just before `target` (or to the end when undefined). */
  async move(dragged: Favorite[], target: Favorite | undefined): Promise<void> {
    const keys = new Set(dragged.map(keyOf));
    if (target && keys.has(keyOf(target))) {
      return; // dropped onto itself
    }
    await this.update((items) => {
      const moved = items.filter((f) => keys.has(keyOf(f)));
      if (moved.length === 0) {
        return items;
      }
      return insertBefore(
        items.filter((f) => !keys.has(keyOf(f))),
        moved,
        target,
      );
    });
  }

  async clearAll(): Promise<void> {
    await this.removeWhere(() => true);
  }

  /** Follow files and folders renamed or moved in VS Code, including favorites inside a moved folder. */
  async handleRenames(
    files: readonly { readonly oldUri: vscode.Uri; readonly newUri: vscode.Uri }[],
  ): Promise<void> {
    const changed = await this.update((items) => {
      let touched = false;
      const renamed = items.map((fav) => {
        const uri = toUri(fav);
        const match = uri && files.find((f) => isSameOrInside(uri, f.oldUri));
        if (!uri || !match) {
          return fav;
        }
        const suffix = uri.path.slice(match.oldUri.path.length);
        const moved = fromUri(match.newUri.with({ path: match.newUri.path + suffix }), fav.type);
        if (!moved) {
          return fav; // moved out of the workspace: shown as "not found"
        }
        touched = true;
        return fav.alias ? { ...moved, alias: fav.alias } : moved;
      });
      if (!touched) {
        return items;
      }
      const seen = new Set<string>();
      return renamed.filter((f) => !seen.has(keyOf(f)) && !!seen.add(keyOf(f)));
    });
    if (!changed) {
      this.refresh();
    }
  }

  /** Re-evaluate state (e.g. files appeared/disappeared on disk) without reloading from the store. */
  refresh(): void {
    void this.refreshContext();
    this._onDidChange.fire();
  }

  dispose(): void {
    this.storeWatcher?.dispose();
    this._onDidChange.dispose();
  }

  private attachWatcher(): void {
    this.storeWatcher = this.store.watch?.(() => {
      void this.reload();
    });
  }

  private async removeWhere(predicate: (fav: Favorite) => boolean): Promise<void> {
    await this.update((items) => {
      const kept = items.filter((f) => !predicate(f));
      return kept.length === items.length ? items : kept;
    });
  }

  private async reload(): Promise<void> {
    try {
      this.items = await this.store.load();
    } catch (err) {
      this.reportError(err); // keep the last known list
    }
    await this.notify();
  }

  /** Apply a change and save it, one at a time; returns whether the list changed. */
  private update(change: (items: Favorite[]) => Favorite[]): Promise<boolean> {
    const run = this.pending.then(() => this.applyUpdate(change));
    this.pending = run.catch(() => undefined);
    return run;
  }

  /**
   * The change is applied to what is currently stored, so a shared file edited elsewhere is not
   * reverted, and one that became unreadable (e.g. git conflict markers) is never overwritten.
   */
  private async applyUpdate(change: (items: Favorite[]) => Favorite[]): Promise<boolean> {
    try {
      const current = await this.store.load();
      const next = change(current);
      if (next === current) {
        return false;
      }
      await this.store.save(next);
      this.items = next;
    } catch (err) {
      this.reportError(err);
      return false;
    }
    await this.notify();
    return true;
  }

  private reportError(err: unknown): void {
    if (!(err instanceof InvalidStoreError)) {
      const reason = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(`Favorites could not be saved: ${reason}`);
      return;
    }
    const message = 'The shared favorites file is invalid. Fix it to keep editing your favorites.';
    void vscode.window.showErrorMessage(message, 'Open File').then((choice) => {
      if (choice) {
        void vscode.commands.executeCommand('vscode.open', err.uri);
      }
    });
  }

  private async notify(): Promise<void> {
    await this.refreshContext();
    this._onDidChange.fire();
  }

  /**
   * Publish the set of favorited paths as a context key so menu `when` clauses
   * can use `resourcePath in akerFavorites.paths`. Both fsPath and uri.path are added
   * to stay correct across platforms (they differ on Windows).
   */
  private async refreshContext(): Promise<void> {
    const map: Record<string, boolean> = {};
    for (const f of this.items) {
      const u = toUri(f);
      if (u) {
        map[u.fsPath] = true;
        map[u.path] = true;
      }
    }
    await vscode.commands.executeCommand('setContext', 'akerFavorites.paths', map);
  }
}

function insertBefore(
  items: Favorite[],
  inserted: Favorite[],
  target: Favorite | undefined,
): Favorite[] {
  const found = target ? items.findIndex((f) => keyOf(f) === keyOf(target)) : -1;
  const index = found < 0 ? items.length : found;
  return [...items.slice(0, index), ...inserted, ...items.slice(index)];
}

function isSameOrInside(uri: vscode.Uri, parent: vscode.Uri): boolean {
  return (
    uri.scheme === parent.scheme &&
    (uri.path === parent.path || uri.path.startsWith(`${parent.path}/`))
  );
}
