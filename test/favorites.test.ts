import * as assert from 'assert';
import * as os from 'os';
import * as path from 'path';
import * as vscode from 'vscode';
import { FavoritesService } from '../src/favoritesService';
import { Favorite } from '../src/model';
import { InvalidStoreError, SharedFileStore } from '../src/store';
import { FavoritesTreeProvider } from '../src/treeProvider';

const folder = vscode.workspace.workspaceFolders![0];
const at = (rel: string) => vscode.Uri.joinPath(folder.uri, rel);
const write = (rel: string, text = '') => vscode.workspace.fs.writeFile(at(rel), Buffer.from(text));
const read = async (rel: string) =>
  Buffer.from(await vscode.workspace.fs.readFile(at(rel))).toString('utf8');

const LIST = '.vscode/test-favorites.json';
const CONFLICT = '<<<<<<< HEAD\n{"version": 1, "favorites": []}\n=======\n';

describe('Favorites', () => {
  let service: FavoritesService;
  const paths = () => service.getAll().map((f) => f.path);
  const stored = async () => (JSON.parse(await read(LIST)).favorites as Favorite[]).map((f) => f.path);

  beforeEach(async () => {
    for (const entry of await vscode.workspace.fs.readDirectory(folder.uri)) {
      await vscode.workspace.fs.delete(at(entry[0]), { recursive: true });
    }
    await write('a.txt');
    await write('b.txt');
    await write('docs/guide/c.md');
    service = new FavoritesService(new SharedFileStore(folder, LIST));
    await service.initialize();
  });

  afterEach(() => service.dispose());

  it('adds files and folders, skips duplicates and reports rejected ones', async () => {
    const outside = vscode.Uri.file(os.tmpdir());
    const result = await service.addUris([at('a.txt'), at('docs'), at('a.txt'), outside]);
    assert.deepStrictEqual(result, { added: 2, duplicates: 1, rejected: 1 });
    assert.deepStrictEqual(
      service.getAll().map((f) => [f.path, f.type]),
      [
        ['a.txt', 'file'],
        ['docs', 'folder'],
      ],
    );
    assert.deepStrictEqual(await stored(), ['a.txt', 'docs']);
  });

  it('never overwrites an invalid shared file, and recovers once it is fixed', async () => {
    await service.addUris([at('a.txt')]);
    for (const bad of [CONFLICT, '{"favorites": "nope"}', '{"favorites": [{"path": 1}]}']) {
      await write(LIST, bad);
      await assert.rejects(new SharedFileStore(folder, LIST).load(), InvalidStoreError);
      await service.addUris([at('b.txt')]);
      assert.strictEqual(await read(LIST), bad);
      assert.deepStrictEqual(paths(), ['a.txt']);
    }
    await write(LIST, '{"version": 1, "favorites": [{"path": "docs", "type": "folder"}]}');
    await service.addUris([at('b.txt')]);
    assert.deepStrictEqual(await stored(), ['docs', 'b.txt']);
  });

  it('does not migrate favorites into an invalid shared file', async () => {
    await service.addUris([at('a.txt')]);
    await write('other.json', CONFLICT);
    await service.setStore(new SharedFileStore(folder, 'other.json'), service.getAll());
    assert.strictEqual(await read('other.json'), CONFLICT);
  });

  it('applies concurrent changes without losing any', async () => {
    await Promise.all([
      service.addUris([at('a.txt')]),
      service.addUris([at('b.txt')]),
      service.addUris([at('docs')]),
    ]);
    assert.deepStrictEqual((await stored()).sort(), ['a.txt', 'b.txt', 'docs']);
  });

  it('follows renamed files and keeps alias and position', async () => {
    await service.addUris([at('a.txt'), at('b.txt')]);
    await service.rename(service.getAll()[0], 'Alpha');
    await service.handleRenames([{ oldUri: at('a.txt'), newUri: at('docs/z.txt') }]);
    assert.deepStrictEqual(paths(), ['docs/z.txt', 'b.txt']);
    assert.strictEqual(service.getAll()[0].alias, 'Alpha');
  });

  it('follows favorites inside a renamed folder, not those in a similarly named one', async () => {
    await write('docs-old/d.md');
    await service.addUris([at('docs'), at('docs/guide/c.md'), at('docs-old/d.md')]);
    await service.handleRenames([{ oldUri: at('docs'), newUri: at('manual') }]);
    assert.deepStrictEqual(paths(), ['manual', 'manual/guide/c.md', 'docs-old/d.md']);
  });

  it('keeps a favorite moved out of the workspace', async () => {
    await service.addUris([at('a.txt')]);
    const outside = vscode.Uri.file(path.join(os.tmpdir(), 'a.txt'));
    await service.handleRenames([{ oldUri: at('a.txt'), newUri: outside }]);
    assert.deepStrictEqual(paths(), ['a.txt']);
  });

  it('reorders, including when dropped onto itself', async () => {
    await service.addUris([at('a.txt'), at('b.txt'), at('docs')]);
    const [a, b, docs] = service.getAll();
    await service.move([docs], a);
    assert.deepStrictEqual(paths(), ['docs', 'a.txt', 'b.txt']);
    await service.move([docs], undefined);
    assert.deepStrictEqual(paths(), ['a.txt', 'b.txt', 'docs']);
    await service.move([a, b], a);
    assert.deepStrictEqual(paths(), ['a.txt', 'b.txt', 'docs']);
  });

  it('drops Explorer files at the target, and reorders its own drags', async () => {
    const tree = new FavoritesTreeProvider(service);
    await service.addUris([at('a.txt'), at('docs')]);
    const [a, docs] = service.getAll();

    const fromExplorer = new vscode.DataTransfer();
    fromExplorer.set('text/uri-list', new vscode.DataTransferItem(`${at('b.txt')}\r\n`));
    await tree.handleDrop(docs, fromExplorer);
    assert.deepStrictEqual(paths(), ['a.txt', 'b.txt', 'docs']);

    const own = new vscode.DataTransfer();
    tree.handleDrag([docs], own);
    assert.strictEqual(await own.get('text/uri-list')?.asString(), at('docs').toString());
    await tree.handleDrop(a, own);
    assert.deepStrictEqual(paths(), ['docs', 'a.txt', 'b.txt']);
  });
});

describe('Extension', () => {
  const shared = async () =>
    (JSON.parse(await read('.vscode/favorites.json')).favorites as Favorite[]) ?? [];
  const run = (command: string, ...args: unknown[]) =>
    vscode.commands.executeCommand(`akerFavorites.${command}`, ...args);

  it('adds, follows a real rename, and removes a multi-selection', async () => {
    await vscode.extensions.getExtension('aker-dev.aker-fav')!.activate();
    await vscode.workspace
      .getConfiguration('akerFavorites')
      .update('storage', 'sharedFile', vscode.ConfigurationTarget.Global);
    await write('a.txt');
    await write('b.txt');
    await write('c.txt');
    await run('add', at('a.txt'), [at('a.txt'), at('b.txt'), at('c.txt')]);
    await until(async () => (await shared()).length === 3);

    const edit = new vscode.WorkspaceEdit();
    edit.renameFile(at('a.txt'), at('renamed.txt'));
    await vscode.workspace.applyEdit(edit);
    await until(async () => (await shared())[0].path === 'renamed.txt');

    const [first, second] = await shared();
    await run('remove', first, [first, second]);
    assert.deepStrictEqual((await shared()).map((f) => f.path), ['c.txt']);
  });
});

async function until(condition: () => Promise<boolean>): Promise<void> {
  for (let i = 0; i < 50; i++) {
    if (await condition().catch(() => false)) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail('Condition not met in time');
}
