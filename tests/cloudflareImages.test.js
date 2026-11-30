import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { createCloudflareImageValidator, inspectImageContainer } from '../server/image-validation-cloudflare.mjs';
import { validateImageWithSharp } from '../server/image-validation-node.mjs';

// Exercises the platform adapter contract and a real decoder. Actual Images
// binding behavior is additionally tested through Wrangler's local runtime.
function localImages({ infoOverride, failDecode = false } = {}) {
  let decodes = 0;
  const binding = {
    async info(stream) {
      const metadata = await sharp(Buffer.from(await new Response(stream).arrayBuffer())).metadata();
      return { format: metadata.format, width: metadata.width, height: metadata.height, ...infoOverride };
    },
    input(stream) {
      return { transform(options) {
        assert.equal(options.width, 1); assert.equal(options.height, 1);
        return { async output({ format }) {
          decodes++;
          assert.equal(format, 'image/png');
          if (failDecode) throw new Error('Corrupt image payload');
          const bytes = await sharp(Buffer.from(await new Response(stream).arrayBuffer()), { failOn: 'warning' }).resize(1, 1).png().toBuffer();
          return { response: () => new Response(bytes) };
        } };
      } };
    },
  };
  return { binding, decodes: () => decodes };
}
const photograph = (format) => sharp({ create: { width: 18, height: 12, channels: 3, background: '#70532b' } }).toFormat(format).toBuffer();
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

test('Workers image validation decodes JPEG, PNG and WebP while preserving exact originals', async () => {
  for (const format of ['jpeg', 'png', 'webp']) {
    const bytes = await photograph(format);
    const before = hash(bytes);
    const images = localImages();
    assert.deepEqual(await createCloudflareImageValidator(images.binding)(bytes), { format, width: 18, height: 12 });
    assert.equal(images.decodes(), 1);
    assert.equal(hash(bytes), before);
    assert.deepEqual(await validateImageWithSharp(bytes), { format, width: 18, height: 12 });
  }
});

test('Workers rejects rotated EXIF containers before touching the Images service', async () => {
  for (const format of ['jpeg', 'png', 'webp']) {
    const bytes = await sharp(await photograph(format)).withMetadata({ orientation: 6 }).toFormat(format).toBuffer();
    assert.throws(() => inspectImageContainer(bytes), /orientation/);
    const normal = await sharp(await photograph(format)).withMetadata({ orientation: 1 }).toFormat(format).toBuffer();
    assert.equal(inspectImageContainer(normal), format);
  }
});

test('Workers rejects animated containers and truncated structures before decode', async () => {
  const png = await photograph('png');
  const animation = Buffer.alloc(20);
  animation.writeUInt32BE(8); animation.write('acTL', 4); animation.writeUInt32BE(2, 8);
  assert.throws(() => inspectImageContainer(Buffer.concat([png.subarray(0, 33), animation, png.subarray(33)])), /still/);
  const webp = await photograph('webp');
  const anim = Buffer.alloc(14); anim.write('ANIM'); anim.writeUInt32LE(6, 4);
  const animated = Buffer.concat([webp, anim]); animated.writeUInt32LE(animated.length - 8, 4);
  assert.throws(() => inspectImageContainer(animated), /still/);
  for (const format of ['jpeg', 'png', 'webp']) {
    const bytes = await photograph(format);
    assert.throws(() => inspectImageContainer(bytes.subarray(0, bytes.length - 3)), /cannot be decoded/);
  }
});

test('Workers refuses corrupt payloads, oversized dimensions and unsupported formats', async () => {
  const bytes = await photograph('jpeg');
  await assert.rejects(createCloudflareImageValidator(localImages({ failDecode: true }).binding)(bytes), /cannot be decoded/);
  const huge = localImages({ infoOverride: { width: 10000, height: 10000 } });
  await assert.rejects(createCloudflareImageValidator(huge.binding)(bytes), /cannot be decoded/);
  assert.equal(huge.decodes(), 0);
  await assert.rejects(createCloudflareImageValidator(localImages().binding)(Buffer.from('<svg></svg>')), /still JPEG/);
  await assert.rejects(createCloudflareImageValidator(localImages().binding)(Buffer.alloc(3 * 1024 * 1024 + 1)), { status: 413 });
  await assert.rejects(createCloudflareImageValidator(undefined)(bytes), { status: 503 });
  const unavailable = localImages().binding;
  unavailable.info = async () => { throw Object.assign(new Error('Images error 9422: allowance exhausted'), { status: 400 }); };
  await assert.rejects(createCloudflareImageValidator(unavailable)(bytes), { status: 503, message: /temporarily unavailable/ });
});
