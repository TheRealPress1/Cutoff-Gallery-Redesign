# Upload validation on Cloudflare

The Worker uses its `IMAGES` binding to inspect and decode uploads. It does not use Cloudflare Images storage, transform the saved original, or load native `sharp` into the Worker. The local Node server and existing Vercel API continue to use `sharp` through the same injected validator contract.

Uploads retain the existing limits: still JPEG, PNG or WebP, at most 3 MiB and 40 million pixels. EXIF orientation must already be applied. Bounded container checks reject animation, rotated EXIF, truncated containers and unsupported formats before a transform. `IMAGES.info()` checks dimensions, then a discarded 1-by-1 PNG transformation exercises the platform decoder. The authenticated upload handler writes the original bytes to the content repository.

Configure `"images": { "binding": "IMAGES" }` in Wrangler and pass `createCloudflareImageValidator(env.IMAGES)` to the shared editor handler. A missing binding fails uploads closed with HTTP 503. Cloudflare error 9422 (free transformation allowance exhausted) also becomes HTTP 503 rather than reporting an invalid photograph.

## Costs and limits

Cloudflare's Images Free plan includes 5,000 unique transformations per month; `info()` is not billed. Validation performs one transformation per upload attempt that reaches decoding. Repeated transformations may be cached by Cloudflare, so this is not an exact billing count. On Free, new transformations beyond the allowance fail instead of creating an overage bill. The editor's content files continue to live in Git, with no Images storage subscription required. Confirm the selected account plan and binding availability before production rollout. See [the binding documentation](https://developers.cloudflare.com/images/optimization/binding/) and [Images pricing](https://developers.cloudflare.com/images/pricing/).

The Images decoder does not expose `sharp`'s strict warning mode. Local Wrangler testing found that a JPEG with a partially damaged scan and a valid ending could be decoded by Images while `sharp` rejected it. This adapter therefore verifies decodability, container limits and dimensions, but does not promise identical corruption detection to `sharp`. It preserves the file the owner previews before publication.

## Verification

`node --test tests/cloudflareImages.test.js` exercises the adapter contract with a real decoder: all three formats, unchanged original bytes, EXIF, animation, truncated containers, decode failure, size limits, and service availability. The existing editor integration tests verify the Node handler after validator injection.

A separate real local Wrangler `IMAGES` binding proof accepted JPEG/PNG/WebP and a 40-megapixel JPEG; it rejected rotated EXIF, truncated containers, invalid JPEG markers, over-40-megapixel images, SVG and over-3-MiB files. Local evidence is recorded in `.context/cloudflare-images-runtime-proof.json`, including the known JPEG tolerance case. Remote Images behavior remains unverified until Cloudflare account access is available; local binding behavior is documented as low fidelity by Cloudflare.
