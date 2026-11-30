import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { CONTENT_REF, storeError, assertRevision, assertAssetPath, validateStoreState, createInitialState, prepareCommit } from './content-store-state.mjs';
export { CONTENT_REF, MAX_ASSET_BYTES, storeError, assertRevision, assertAssetPath, validateStoreState, createInitialState, prepareCommit } from './content-store-state.mjs';

function runGit(directory, args, input, extraEnv = {}) {
  return new Promise((resolveCommand, reject) => {
    const child = spawn('git', ['--git-dir', directory, '-c', 'core.hooksPath=/dev/null', '-c', 'commit.gpgSign=false', ...args], {
      env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 'Cut Off Gallery',
        GIT_AUTHOR_EMAIL: 'editor@cutoff.invalid', GIT_COMMITTER_NAME: 'Cut Off Gallery',
        GIT_COMMITTER_EMAIL: 'editor@cutoff.invalid', ...extraEnv },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const output = [];
    let length = 0;
    child.stdout.on('data', (chunk) => { length += chunk.length; if (length > 32 * 1024 * 1024) child.kill(); else output.push(chunk); });
    // Git errors may contain environment-specific paths. Do not expose them to API clients.
    child.stderr.resume();
    child.on('error', () => reject(storeError('STORE_UNAVAILABLE', 'Local Git storage could not be started.')));
    child.on('close', (code) => code === 0 ? resolveCommand(Buffer.concat(output))
      : reject(storeError('GIT_COMMAND_FAILED', 'Local Git storage operation failed.')));
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

export async function createLocalGitStore({ directory, seedDocument } = {}) {
  if (!directory) throw storeError('STORE_NOT_CONFIGURED', 'Set GALLERY_LOCAL_CONTENT_DIR for local Git storage.', 503);
  const repository = resolve(directory);
  await mkdir(repository, { recursive: true, mode: 0o700 });
  const existing = await readdir(repository);
  if (!existing.length) await runGit(repository, ['init', '--bare', '--initial-branch=main', repository]);
  else if (!existing.includes('HEAD') || !existing.includes('objects') || !existing.includes('config')) {
    throw storeError('INVALID_REPOSITORY', 'Use an empty directory or an existing bare Git repository for local content storage.');
  }
  const bare = (await runGit(repository, ['rev-parse', '--is-bare-repository'])).toString().trim();
  if (bare !== 'true') throw storeError('INVALID_REPOSITORY', 'Local content storage must use a bare repository.');
  const head = async () => assertRevision((await runGit(repository, ['rev-parse', '--verify', CONTENT_REF])).toString().trim());
  const readBlob = async (path, revision) => runGit(repository, ['cat-file', 'blob', `${assertRevision(revision)}:${path}`]);
  const writeCommit = async (parent, files) => {
    const temporary = await mkdtemp(join(tmpdir(), 'cutoff-git-index-'));
    const env = { GIT_INDEX_FILE: join(temporary, 'index') };
    try {
      if (parent) await runGit(repository, ['read-tree', parent], undefined, env);
      else await runGit(repository, ['read-tree', '--empty'], undefined, env);
      for (const file of files) {
        const sha = (await runGit(repository, ['hash-object', '-w', '--stdin'], file.bytes)).toString().trim();
        await runGit(repository, ['update-index', '--add', '--cacheinfo', `100644,${sha},${file.path}`], undefined, env);
      }
      const tree = (await runGit(repository, ['write-tree'], undefined, env)).toString().trim();
      const args = ['commit-tree', tree, '-m', 'Save gallery content'];
      if (parent) args.push('-p', parent);
      const revision = (await runGit(repository, args)).toString().trim();
      try { await runGit(repository, ['update-ref', CONTENT_REF, revision, parent || '0'.repeat(40)]); }
      catch {
        throw storeError('REVISION_CONFLICT', 'Content changed in another session. Reload before saving.', 409);
      }
      return revision;
    } finally { await rm(temporary, { recursive: true, force: true }); }
  };
  try { await head(); }
  catch {
    const state = createInitialState(seedDocument);
    try { await writeCommit(null, [{ path: 'state.json', bytes: Buffer.from(JSON.stringify(state)) }]); }
    catch (error) { if (error.code !== 'REVISION_CONFLICT') throw error; await head(); }
  }
  return {
    kind: 'local-git',
    async read(revision) {
      const selected = revision ? assertRevision(revision) : await head();
      const state = validateStoreState(JSON.parse((await readBlob('state.json', selected)).toString('utf8')));
      return { revision: selected, state };
    },
    async commit(expectedRevision, nextState, files = []) {
      assertRevision(expectedRevision);
      if (await head() !== expectedRevision) throw storeError('REVISION_CONFLICT', 'Content changed in another session. Reload before saving.', 409);
      const { state: previous } = await this.read(expectedRevision);
      const { state, assetFiles } = prepareCommit(previous, nextState, files);
      return writeCommit(expectedRevision, [{ path: 'state.json', bytes: Buffer.from(JSON.stringify(state)) }, ...assetFiles]);
    },
    async readAsset(path, revision) {
      return readBlob(assertAssetPath(path), revision ? assertRevision(revision) : await head());
    },
  };
}

export async function createContentStore(env = process.env) {
  if (env.GALLERY_CONTENT_REPO) {
    const { createGitHubStore } = await import('./github-store.mjs');
    return createGitHubStore({ repository: env.GALLERY_CONTENT_REPO, token: env.GALLERY_GITHUB_TOKEN });
  }
  if (env.GALLERY_GITHUB_TOKEN) throw storeError('STORE_NOT_CONFIGURED', 'GALLERY_CONTENT_REPO is required with the GitHub content token.', 503);
  if (env.GALLERY_LOCAL_CONTENT_DIR) {
    if (env.VERCEL) throw storeError('STORE_NOT_CONFIGURED', 'Vercel requires persistent GitHub content storage; local Git storage is for the local proof.', 503);
    return createLocalGitStore({ directory: env.GALLERY_LOCAL_CONTENT_DIR });
  }
  throw storeError('STORE_NOT_CONFIGURED', 'Gallery content storage is not configured.', 503);
}
