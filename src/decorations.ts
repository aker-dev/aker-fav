import * as vscode from 'vscode';
import { toUri } from './model';
import { FavoritesService } from './favoritesService';

/** Paints a ★ badge on favorited files and folders in the Explorer. */
export class FavoritesDecorationProvider implements vscode.FileDecorationProvider {
  private readonly _onDidChange = new vscode.EventEmitter<vscode.Uri[] | undefined>();
  readonly onDidChangeFileDecorations = this._onDidChange.event;

  private enabled: boolean;

  constructor(private readonly service: FavoritesService) {
    this.enabled = vscode.workspace
      .getConfiguration('akerFavorites')
      .get<boolean>('showBadge', true);
    service.onDidChange(() => this._onDidChange.fire(undefined));
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled !== enabled) {
      this.enabled = enabled;
      this._onDidChange.fire(undefined);
    }
  }

  provideFileDecoration(uri: vscode.Uri): vscode.FileDecoration | undefined {
    if (!this.enabled) {
      return undefined;
    }
    // Only decorate real files in the Explorer — never our Favorites tree items (custom scheme).
    if (uri.scheme !== 'file') {
      return undefined;
    }
    const isFavorite = this.service.getAll().some((f) => toUri(f)?.fsPath === uri.fsPath);
    if (!isFavorite) {
      return undefined;
    }
    return new vscode.FileDecoration('★', 'Favorite', new vscode.ThemeColor('charts.yellow'));
  }
}
