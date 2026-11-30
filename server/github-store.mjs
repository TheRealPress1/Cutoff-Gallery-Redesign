import { assertAssetPath, assertRevision, prepareCommit, storeError, validateStoreState } from './content-store-state.mjs';

const API = 'https://api.github.com';
const API_VERSION = '2026-03-10';
const FIXED_REF = 'heads/main';

export function createGitHubStore({ repository, token } = {}) {
  if (typeof repository !== 'string' || !/^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(repository) || !token) {
    throw storeError('STORE_NOT_CONFIGURED', 'Configure a private content repository and server GitHub token.', 503);
  }
  const base = `/repos/${repository}`;
  async function request(path, { method = 'GET', body } = {}) {
    let response;
    try {
      response = await fetch(`${API}${base}${path}`, {
        method, headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': API_VERSION, 'Content-Type': 'application/json', 'User-Agent': 'Cut-Off-Gallery-Editor' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        // Workers supports manual/follow only. Reject any 3xx below without
        // forwarding the private repository token to a redirect destination.
        signal: AbortSignal.timeout(20000), redirect: 'manual', cache: 'no-store',
      });
    } catch { throw storeError('STORE_UNAVAILABLE', 'GitHub content storage is temporarily unavailable.', 503); }
    if (!response.ok) {
      // Never include upstream bodies, signed URLs, or authorization details in errors.
      const error = storeError('GITHUB_REQUEST_FAILED', `GitHub content storage returned ${response.status}.`, 503);
      error.upstreamStatus = response.status;
      throw error;
    }
    return response.json();
  }
  async function assertPrivate() {
    const details = await request('');
    if (details.private !== true) throw storeError('PUBLIC_CONTENT_REPOSITORY', 'Gallery drafts require a private content repository.', 503);
  }
  async function head() {
    const ref = await request(`/git/ref/${FIXED_REF}`);
    if (ref.ref !== `refs/${FIXED_REF}` || ref.object.type !== 'commit') throw storeError('INVALID_REPOSITORY', 'Content main branch is invalid.', 503);
    return assertRevision(ref.object.sha);
  }
  async function treeAt(revision) {
    const commit = await request(`/git/commits/${assertRevision(revision)}`);
    const tree = await request(`/git/trees/${assertRevision(commit.tree.sha)}?recursive=1`);
    if (tree.truncated || !Array.isArray(tree.tree)) throw storeError('INVALID_REPOSITORY', 'Content repository tree exceeds the supported size.', 503);
    return { treeSha: commit.tree.sha, entries: tree.tree };
  }
  async function blob(path, revision) {
    const { entries } = await treeAt(revision);
    const entry = entries.find((candidate) => candidate.path === path);
    if (!entry || entry.type !== 'blob' || entry.mode !== '100644') throw storeError('CONTENT_NOT_FOUND', 'Content file was not found.', 404);
    const result = await request(`/git/blobs/${assertRevision(entry.sha)}`);
    if (result.encoding !== 'base64') throw storeError('INVALID_REPOSITORY', 'Unsupported GitHub file encoding.', 503);
    return Buffer.from(result.content, 'base64');
  }
  async function readState(revision) {
    return validateStoreState(JSON.parse((await blob('state.json', revision)).toString('utf8')));
  }
  return {
    kind: 'github',
    async read(revision) {
      await assertPrivate();
      const selected = revision ? assertRevision(revision) : await head();
      return { revision: selected, state: await readState(selected) };
    },
    async commit(expectedRevision, nextState, files = []) {
      assertRevision(expectedRevision);
      await assertPrivate();
      if (await head() !== expectedRevision) throw storeError('REVISION_CONFLICT', 'Content changed in another session. Reload before saving.', 409);
      const previous = await readState(expectedRevision);
      const { state, assetFiles } = prepareCommit(previous, nextState, files);
      const allFiles = [{ path: 'state.json', bytes: Buffer.from(JSON.stringify(state)) }, ...assetFiles];
      const entries = await Promise.all(allFiles.map(async (file) => {
        const created = await request('/git/blobs', { method: 'POST', body: { content: file.bytes.toString('base64'), encoding: 'base64' } });
        return { path: file.path, mode: '100644', type: 'blob', sha: assertRevision(created.sha) };
      }));
      const parent = await request(`/git/commits/${expectedRevision}`);
      const tree = await request('/git/trees', { method: 'POST', body: { base_tree: assertRevision(parent.tree.sha), tree: entries } });
      const commit = await request('/git/commits', { method: 'POST', body: { message: 'Save gallery content',
        tree: assertRevision(tree.sha), parents: [expectedRevision] } });
      const revision = assertRevision(commit.sha);
      try {
        // A sibling commit from another save cannot fast-forward this fixed branch.
        await request(`/git/refs/${FIXED_REF}`, { method: 'PATCH', body: { sha: revision, force: false } });
      } catch (error) {
        if ([409, 422].includes(error.upstreamStatus)) {
          throw storeError('REVISION_CONFLICT', 'Content changed in another session. Reload before saving.', 409);
        }
        throw error;
      }
      return revision;
    },
    async readAsset(path, revision) {
      assertAssetPath(path);
      await assertPrivate();
      return blob(path, revision ? assertRevision(revision) : await head());
    },
  };
}
