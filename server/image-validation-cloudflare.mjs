const MAX_IMAGE = 3 * 1024 * 1024;
const MAX_PIXELS = 40000000;
const invalid = () => Object.assign(new Error('This photograph cannot be decoded. Choose a valid JPEG, PNG or WebP image.'), { status: 400 });
const unsupported = () => Object.assign(new Error('Use a still JPEG, PNG or WebP with its orientation applied before uploading.'), { status: 400 });

function ascii(bytes, start, length) {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

// Cloudflare info() supplies format/dimensions, but not EXIF orientation or
// animation. Inspect those bounded container fields before decoding pixels.
function checkExif(bytes) {
  let offset = ascii(bytes, 0, 6) === 'Exif\0\0' ? 6 : 0;
  if (bytes.length < offset + 8) throw invalid();
  const order = ascii(bytes, offset, 2);
  if (!['II', 'MM'].includes(order)) throw invalid();
  const little = order === 'II';
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, bytes.byteLength - offset);
  if (view.getUint16(2, little) !== 42) throw invalid();
  const directory = view.getUint32(4, little);
  if (directory < 8 || directory + 2 > view.byteLength) throw invalid();
  const count = view.getUint16(directory, little);
  if (directory + 2 + count * 12 + 4 > view.byteLength) throw invalid();
  for (let index = 0; index < count; index++) {
    const entry = directory + 2 + index * 12;
    if (view.getUint16(entry, little) !== 0x0112) continue;
    if (view.getUint16(entry + 2, little) !== 3 || view.getUint32(entry + 4, little) !== 1 || view.getUint16(entry + 8, little) !== 1) throw unsupported();
  }
}

export function inspectImageContainer(input) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length >= 8 && ascii(bytes, 0, 8) === '\x89PNG\r\n\x1a\n') {
    let offset = 8;
    let ended = false;
    while (offset + 12 <= bytes.length) {
      const length = view.getUint32(offset);
      const type = ascii(bytes, offset + 4, 4);
      const next = offset + 12 + length;
      if (next > bytes.length) throw invalid();
      if (type === 'acTL' || type === 'fcTL' || type === 'fdAT') throw unsupported();
      if (type === 'eXIf') checkExif(bytes.subarray(offset + 8, offset + 8 + length));
      if (type === 'IEND') { ended = length === 0 && next === bytes.length; break; }
      offset = next;
    }
    if (!ended) throw invalid();
    return 'png';
  }
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    if (view.getUint32(4, true) + 8 !== bytes.length) throw invalid();
    let offset = 12;
    let image = false;
    while (offset + 8 <= bytes.length) {
      const type = ascii(bytes, offset, 4);
      const length = view.getUint32(offset + 4, true);
      const next = offset + 8 + length + (length % 2);
      if (next > bytes.length) throw invalid();
      if (type === 'ANIM' || type === 'ANMF' || (type === 'VP8X' && length >= 1 && bytes[offset + 8] & 2)) throw unsupported();
      if (type === 'EXIF') checkExif(bytes.subarray(offset + 8, offset + 8 + length));
      if (type === 'VP8 ' || type === 'VP8L') image = true;
      offset = next;
    }
    if (!image || offset !== bytes.length) throw invalid();
    return 'webp';
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    if (bytes.at(-2) !== 0xff || bytes.at(-1) !== 0xd9) throw invalid();
    let offset = 2;
    let scan = false;
    while (offset < bytes.length - 2) {
      if (bytes[offset++] !== 0xff) throw invalid();
      while (bytes[offset] === 0xff) offset++;
      const marker = bytes[offset++];
      if (marker === 0xd9) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      if (offset + 2 > bytes.length) throw invalid();
      const length = view.getUint16(offset);
      if (length < 2 || offset + length > bytes.length) throw invalid();
      if (marker === 0xe1 && ascii(bytes, offset + 2, 6) === 'Exif\0\0') checkExif(bytes.subarray(offset + 2, offset + length));
      if (marker === 0xda) { scan = true; break; }
      offset += length;
    }
    if (!scan) throw invalid();
    return 'jpeg';
  }
  throw unsupported();
}

/** Keep originals private and unchanged. The tiny decode result is discarded. */
export function createCloudflareImageValidator(images) {
  return async function validateImage(bytes) {
    if (!images?.info || !images?.input) throw Object.assign(new Error('Photograph uploads are not configured for this deployment.'), { status: 503 });
    if (!bytes.length || bytes.length > MAX_IMAGE) throw Object.assign(new Error('Choose one JPEG, PNG or WebP photograph up to 3 MB.'), { status: 413 });
    const format = inspectImageContainer(bytes);
    const stream = () => new Blob([bytes]).stream();
    try {
      const metadata = await images.info(stream());
      const { width, height } = metadata;
      if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0 || width * height > MAX_PIXELS) throw invalid();
      const reported = String(metadata.format || '').toLowerCase().replace(/^image\//, '').replace(/^jpg$/, 'jpeg');
      if (reported !== format) throw invalid();
      // info() alone accepts headers. Exercise the image decoder without
      // allocating a full photograph in the Worker heap. Cloudflare can repair
      // some partially damaged JPEGs; it does not expose sharp's strict warning
      // mode. The owner still reviews the preserved original before publishing.
      const decoded = await images.input(stream()).transform({ width: 1, height: 1, fit: 'contain' }).output({ format: 'image/png' });
      const response = decoded.response();
      if (!response.ok || !(await response.arrayBuffer()).byteLength) throw invalid();
      return { format, width, height };
    } catch (error) {
      if (/\b9422\b/.test(String(error?.message)) || error?.code === 9422) {
        throw Object.assign(new Error('Image validation is temporarily unavailable. Retry later or check the Cloudflare Images allowance.'), { status: 503 });
      }
      if (error.status) throw error;
      throw invalid();
    }
  };
}
