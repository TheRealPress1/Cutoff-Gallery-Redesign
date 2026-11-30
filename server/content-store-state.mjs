// Runtime-neutral content invariants shared by local Git and Cloudflare/GitHub.
import { createSeedDocument } from '../src/content/seed.js';
import documentSchema from '../shared/gallery-document.cjs';

export const CONTENT_REF = 'refs/heads/main';
export const MAX_ASSET_BYTES = 3 * 1024 * 1024;
const SHA = /^[a-f0-9]{40}$/;
const ID = /^[a-z0-9]{15}$/;
const MIME_BY_EXTENSION = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

export function storeError(code, message, status = 500) {
  return Object.assign(new Error(message), { code, status, statusCode: status });
}

export function assertRevision(revision) {
  if (!SHA.test(revision || '')) throw storeError('INVALID_REVISION', 'A valid content revision is required.', 400);
  return revision;
}

export function assertAssetPath(path) {
  if (typeof path !== 'string' || !/^assets\/[a-z0-9]{15}\.(jpg|png|webp)$/.test(path)) {
    throw storeError('INVALID_ASSET', 'Invalid gallery asset path.', 400);
  }
  return path;
}

export function validateStoreState(input) {
  if (!input || input.schemaVersion !== 1 || !Array.isArray(input.versions) || !input.versions.length
    || !input.assets || typeof input.assets !== 'object' || Array.isArray(input.assets)) {
    throw storeError('INVALID_STATE', 'Invalid gallery content state.', 400);
  }
  if (JSON.stringify(input).length > 24 * 1024 * 1024) throw storeError('INVALID_STATE', 'Content history is too large.', 400);
  const assets = {};
  for (const [id, metadata] of Object.entries(input.assets)) {
    if (!ID.test(id) || !metadata || typeof metadata !== 'object') throw storeError('INVALID_ASSET', 'Invalid asset metadata.', 400);
    const path = assertAssetPath(metadata.path);
    const extension = path.split('.').pop();
    if (path !== `assets/${id}.${extension}` || metadata.mime !== MIME_BY_EXTENSION[extension]
      || !Number.isInteger(metadata.width) || !Number.isInteger(metadata.height)
      || metadata.width < 100 || metadata.height < 100 || metadata.width > 16000 || metadata.height > 16000
      || metadata.width * metadata.height > 60000000) {
      throw storeError('INVALID_ASSET', 'Asset dimensions or media type are invalid.', 400);
    }
    assets[id] = { path, mime: metadata.mime, width: metadata.width, height: metadata.height };
    if (metadata.size !== undefined) {
      if (!Number.isInteger(metadata.size) || metadata.size < 1 || metadata.size > MAX_ASSET_BYTES) {
        throw storeError('INVALID_ASSET', 'Asset size is invalid.', 400);
      }
      assets[id].size = metadata.size;
    }
  }
  const validateDocument = (inputDocument) => {
    let document;
    try { document = documentSchema.validateDocument(inputDocument); }
    catch (error) { throw storeError('INVALID_DOCUMENT', error.message, 400); }
    for (const artwork of document.artworks) {
      if (!artwork.image.startsWith('/api/gallery/assets/')) continue;
      const asset = assets[artwork.image.split('/').pop()];
      if (!asset || artwork.width !== asset.width || artwork.height !== asset.height) {
        throw storeError('INVALID_ASSET', 'An artwork references an unknown image or incorrect image dimensions.', 400);
      }
    }
    return document;
  };
  const seen = new Set();
  const versions = input.versions.map((version) => {
    if (!version || typeof version.id !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(version.id)
      || seen.has(version.id) || typeof version.createdAt !== 'string' || version.createdAt.length > 40
      || !Number.isFinite(Date.parse(version.createdAt))) {
      throw storeError('INVALID_STATE', 'Invalid published version.', 400);
    }
    seen.add(version.id);
    const result = { id: version.id, createdAt: version.createdAt, document: validateDocument(version.document) };
    if (version.restoredFrom !== undefined) {
      if (typeof version.restoredFrom !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(version.restoredFrom)) {
        throw storeError('INVALID_STATE', 'Invalid restoration reference.', 400);
      }
      result.restoredFrom = version.restoredFrom;
    }
    return result;
  });
  if (!seen.has(input.publishedVersion)) throw storeError('INVALID_STATE', 'Published version is missing.', 400);
  return { schemaVersion: 1, draft: validateDocument(input.draft), publishedVersion: input.publishedVersion, versions, assets };
}

export function createInitialState(seedDocument = createSeedDocument()) {
  return validateStoreState({ schemaVersion: 1, draft: seedDocument, publishedVersion: 'seed',
    versions: [{ id: 'seed', createdAt: new Date().toISOString(), document: seedDocument }], assets: {} });
}

export function prepareCommit(previous, next, files = []) {
  const state = validateStoreState(next);
  for (const version of previous.versions) {
    const retained = state.versions.find((candidate) => candidate.id === version.id);
    if (JSON.stringify(retained) !== JSON.stringify(version)) {
      throw storeError('IMMUTABLE_HISTORY', 'Previously published versions cannot be changed or removed.', 400);
    }
  }
  for (const [id, asset] of Object.entries(previous.assets)) {
    if (JSON.stringify(state.assets[id]) !== JSON.stringify(asset)) {
      throw storeError('IMMUTABLE_ASSET', 'Existing assets cannot be changed or removed.', 400);
    }
  }
  if (!Array.isArray(files)) throw storeError('INVALID_ASSET', 'Asset files must be an array.', 400);
  const paths = new Set();
  const assetFiles = files.map((file) => {
    const path = assertAssetPath(file.path);
    const id = path.slice(7).split('.')[0];
    if (!Buffer.isBuffer(file.bytes) || !file.bytes.length || file.bytes.length > MAX_ASSET_BYTES
      || paths.has(path) || previous.assets[id] || !state.assets[id] || state.assets[id].path !== path
      || (state.assets[id].size !== undefined && state.assets[id].size !== file.bytes.length)) {
      throw storeError('INVALID_ASSET', 'Upload must add one new asset with matching metadata, up to 3 MiB.', 400);
    }
    paths.add(path);
    return { path, bytes: file.bytes };
  });
  for (const [id, asset] of Object.entries(state.assets)) {
    if (!previous.assets[id] && !paths.has(asset.path)) throw storeError('INVALID_ASSET', 'New asset bytes are missing.', 400);
  }
  return { state, assetFiles };
}

