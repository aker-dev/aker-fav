import * as vscode from 'vscode';
import { Favorite, FavoriteType, fromUri, keyOf, toUri } from './model';
import { FavoritesStore } from './store';

/**
 * Single source of truth for the favorites list. Owns the in-memory state,
 * persistence, the `favorites.paths` context key (used by menu when-clauses)
 * and notifies the tree view / decorations on every change.
 */
export class FavoritesService implements vscode.Disposable {
  private items: Favorite[] = [];
  private store: FavoritesStore;
  private storeWatcher: vscode.Disposable | undefined;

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
      const existing = await store.load();
      if (existing.length === 0) {
        await store.save(migrateFrom);
      }
    }
    await this.reload();
    this.attachWatcher();
  }

  getAll(): Favorite[] {
    return this.items;
  }

  has(uri: vscode.Uri): boolean {
    return this.items.some((f) => toUri(f)?.fsPath === uri.fsPath);
  }

  /** Add one or more resources; returns how many were actually added (skips duplicates). */
  async addUris(uris: vscode.Uri[]): Promise<number> {
    let added = 0;
    for (const uri of uris) {
      let type: FavoriteType;
      try {
        const stat = await vscode.workspace.fs.stat(uri);
        type = stat.type === vscode.FileType.Directory ? 'folder' : 'file';
      } catch {
        continue;
      }
      const fav = fromUri(uri, type);
      if (!fav) {
        continue;
      }
      if (this.items.some((f) => keyOf(f) === keyOf(fav))) {
        continue;
      }
      this.items.push(fav);
      added++;
    }
    if (added > 0) {
      await this.persist();
    }
    return added;
  }

  async remove(fav: Favorite): Promise<void> {
    const before = this.items.length;
    this.items = this.items.filter((f) => keyOf(f) !== keyOf(fav));
    if (this.items.length !== before) {
      await this.persist();
    }
  }

  async removeByUri(uri: vscode.Uri): Promise<void> {
    const before = this.items.length;
    this.items = this.items.filter((f) => toUri(f)?.fsPath !== uri.fsPath);
    if (this.items.length !== before) {
      await this.persist();
    }
  }

  async rename(fav: Favorite, alias: string): Promise<void> {
    const target = this.items.find((f) => keyOf(f) === keyOf(fav));
    if (!target) {
      return;
    }
    const trimmed = alias.trim();
    target.alias = trimmed.length > 0 ? trimmed : undefined;
    await this.persist();
  }

  /** Reorder: move the dragged favorites just before `target` (or to the end when undefined). */
  async move(dragged: Favorite[], target: Favorite | undefined): Promise<void> {
    const draggedKeys = new Set(dragged.map(keyOf));
    const draggedItems = this.items.filter((f) => draggedKeys.has(keyOf(f)));
    if (draggedItems.length === 0) {
      return;
    }
    const remaining = this.items.filter((f) => !draggedKeys.has(keyOf(f)));
    let index = target ? remaining.findIndex((f) => keyOf(f) === keyOf(target)) : remaining.length;
    if (index < 0) {
      index = remaining.length;
    }
    remaining.splice(index, 0, ...draggedItems);
    this.items = remaining;
    await this.persist();
  }

  async clearAll(): Promise<void> {
    if (this.items.length === 0) {
      return;
    }
    this.items = [];
    await this.persist();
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

  private async reload(): Promise<void> {
    this.items = await this.store.load();
    await this.refreshContext();
    this._onDidChange.fire();
  }

  private async persist(): Promise<void> {
    await this.store.save(this.items);
    await this.refreshContext();
    this._onDidChange.fire();
  }

  /**
   * Publish the set of favorited paths as a context key so menu `when` clauses
   * can use `resourcePath in favorites.paths`. Both fsPath and uri.path are added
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
    await vscode.commands.executeCommand('setContext', 'favorites.paths', map);
  }
}
