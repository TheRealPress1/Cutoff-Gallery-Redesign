import sharp from 'sharp';

/** Native decoder for local development and Vercel; never imported by Workers. */
export async function validateImageWithSharp(bytes) {
  try {
    const metadata = await sharp(bytes, { limitInputPixels: 40000000, failOn: 'warning' }).metadata();
    await sharp(bytes, { limitInputPixels: 40000000, failOn: 'warning' }).stats();
    if (!['jpeg', 'png', 'webp'].includes(metadata.format) || metadata.pages > 1 || (metadata.orientation && metadata.orientation !== 1)) {
      throw Object.assign(new Error('Use a still JPEG, PNG or WebP with its orientation applied before uploading.'), { status: 400 });
    }
    return { format: metadata.format, width: metadata.width, height: metadata.height };
  } catch (error) {
    if (error.status) throw error;
    throw Object.assign(new Error('This photograph cannot be decoded. Choose a valid JPEG, PNG or WebP image.'), { status: 400 });
  }
}
