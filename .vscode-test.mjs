import { defineConfig } from '@vscode/test-cli';
import { mkdtempSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// Tests run in a throwaway workspace so the repository is never modified.
const tmp = (name) => realpathSync(mkdtempSync(join(tmpdir(), name)));

export default defineConfig({
  files: 'out/test/**/*.test.js',
  workspaceFolder: tmp('fav-ws-'),
  // A short user-data path: macOS limits the length of VS Code's IPC socket path.
  launchArgs: ['--disable-extensions', `--user-data-dir=${tmp('fav-')}`],
  mocha: { ui: 'bdd', timeout: 15000 },
});
