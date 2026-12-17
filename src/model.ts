import * as path from 'path';
import * as vscode from 'vscode';

export type FavoriteType = 'file' | 'folder';

export interface Favorite {
  /** Path relative to its workspace folder, using forward slashes (portable & shareable). */
  path: string;
  /** Optional display alias; when absent the basename is shown. */
  alias?: string;
  type: FavoriteType;
  /** Name of the owning workspace folder (multi-root). Omitted in single-root workspaces. */
  folder?: string;
}

/** Type guard for favorites coming from command arguments or the shared file. */
export function isFavorite(x: unknown): x is Favorite {
  return (
    !!x &&
    typeof x === 'object' &&
    !(x instanceof vscode.Uri) &&
    typeof (x as Favorite).path === 'string' &&
    ((x as Favorite).type === 'file' || (x as Favorite).type === 'folder')
  );
}

/** Resolve the workspace folder that owns a favorite. */
export function getWorkspaceFolder(fav: Favorite): vscode.WorkspaceFolder | undefined {
  const folders = vscode.workspace.workspaceFolders ?? [];
  if (folders.length === 0) {
    return undefined;
  }
  if (fav.folder) {
    return folders.find((f) => f.name === fav.folder) ?? folders[0];
  }
  return folders[0];
}

/** Absolute URI of a favorite, or undefined when no workspace folder matches. */
export function toUri(fav: Favorite): vscode.Uri | undefined {
  const wf = getWorkspaceFolder(fav);
  if (!wf) {
    return undefined;
  }
  return vscode.Uri.joinPath(wf.uri, ...fav.path.split('/'));
}

/** Build a Favorite from an explorer resource URI, or undefined if outside any workspace folder. */
export function fromUri(uri: vscode.Uri, type: FavoriteType): Favorite | undefined {
  const wf = vscode.workspace.getWorkspaceFolder(uri);
  if (!wf) {
    return undefined;
  }
  const relative = path.relative(wf.uri.fsPath, uri.fsPath).split(path.sep).join('/');
  const folders = vscode.workspace.workspaceFolders ?? [];
  return {
    path: relative,
    type,
    folder: folders.length > 1 ? wf.name : undefined,
  };
}

/** Display label for a favorite (alias if set, otherwise the basename). */
export function labelOf(fav: Favorite): string {
  return fav.alias && fav.alias.length > 0 ? fav.alias : path.basename(fav.path);
}

/** Stable identity key for a favorite (owning folder + relative path). */
export function keyOf(fav: Favorite): string {
  return `${fav.folder ?? ''}::${fav.path}`;
}
