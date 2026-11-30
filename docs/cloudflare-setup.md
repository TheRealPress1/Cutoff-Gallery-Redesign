# Cloudflare migration

Status on 30 November 2026: **public preview deployed** in the developer’s Cloudflare account at https://cutoff-gallery.therealpress1.workers.dev. The public desktop/mobile experience passed hosted checks. **Owner editing remains closed** until GitHub OAuth, the scoped content token, and Workers Builds/deploy hook are connected. The current gallery domain and existing Vercel deployment are unchanged; no Workers paid plan was activated.

## Current preview and handover

- Worker: `cutoff-gallery`; preview origin: `https://cutoff-gallery.therealpress1.workers.dev`.
- Application: `TheRealPress1/Cutoff-Gallery-Redesign`, branch `TheRealPress1/cutoff-gallery-3d-redesign`; deployed application commit `78be592`.
- Content: `TheRealPress1/cutoff-gallery-content`, **private**, branch `main`. The current local content and all nine publication records were copied with their Git history and four original asset blobs. The hosted publication marker matches that repository’s imported revision.
- Temporary proposed owner: GitHub `TheRealPress1`, numeric ID `196794263`. This is the developer’s demo access, not an assertion that the client uses that identity. The client’s identity remains to be supplied before handing over editor access.
- Public hosted proof: `.context/cloudflare-live-public-proof.json` (13 checks); French/English raw HTML, metadata, full interviews, redirects, 404s, navigation and desktop/mobile museum behavior passed. Expected unconfigured admin responses are 503; this is not a working-editor launch.

The next account setup needs a GitHub OAuth application with homepage `https://cutoff-gallery.therealpress1.workers.dev` and callback `https://cutoff-gallery.therealpress1.workers.dev/api/auth/callback/github`, a fine-grained token limited to the private content repository, and a Workers Builds Git connection/deploy hook for the existing application branch. Standard Wrangler OAuth authenticated deployment successfully, but the Builds configuration API returned 403 with that credential. Configure Builds through the dashboard, or deliberately issue the documented dedicated token; do not substitute a broad GitHub CLI token for content credentials.

The client will eventually use a separate Cloudflare account. Plan to redeploy there and recreate bindings, secrets, build integration and hook, then update the login origin/OAuth callback. Preserve or transfer the private Git repository and authorize the client’s own GitHub ID. Cloudflare account membership grants access within the same account; it does not move this Worker and its billing to a separate account. Do not transfer the entire developer account, which already contains unrelated services. See [Cloudflare account members](https://developers.cloudflare.com/fundamentals/manage-members/manage/), [build configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) and [GitHub repository transfers](https://docs.github.com/en/repositories/creating-and-managing-repositories/transferring-a-repository).

## What runs where

Cloudflare Workers Static Assets serves the built React/Three.js site. The Worker handles `/api/*`, including Auth.js sign-in, owner permission checks, private draft access, uploads and publication requests. A separate **private GitHub repository** persists content and original uploaded images; the Worker filesystem is not storage. The application repository can remain public. Never put drafts, content state, local demo files or credentials in it.

Publishing writes a version to the content repository and requests a Cloudflare Workers Build. The build reads one immutable Git commit and includes only the selected published document and its referenced images. The editor reports success only when the deployed `/content-version.json` matches. Restore creates another publication with the chosen historical content. No CMS subscription or continuously running application server is required.

The owner still has the existing editor controls and boundaries. This migration changes hosting, not the design, page routes, museum interactions, or editing scope.

The SEO migration now publishes 23 real routes in each language, including the eight artwork pages and seven photographer pages. See [SEO migration and verification](seo-migration.md) for the imported content, editor controls and launch checklist. The museum remains at `/gallery`; artwork URLs retain the original site's paths.

## French and English hostnames

Attach both `cutoffgallery.art` and `en.cutoffgallery.art` to the same Worker when the client approves the domain cutover. `GALLERY_PUBLIC_ORIGIN_FR` and `GALLERY_PUBLIC_ORIGIN_EN` default to those HTTPS origins; if changed, supply matching values to the build and runtime. They control canonical URLs, reciprocal language links and sitemaps. `GALLERY_SITE_ORIGIN` remains the exact owner-login origin, normally the French hostname, and must match its GitHub OAuth callback.

The Worker selects prerendered French or English HTML by hostname. The English `/admin` redirects to the French owner area. Temporary demo hosts are marked `noindex`; they support `?lang=en` for review without changing the live site's DNS. Verify the two language sitemaps after cutover before updating Search Console. The imported legal hosting statement and the original newsletter signup destination must be reviewed before replacing Squarespace.

## Local commands

Use Node.js 24.x as declared in `package.json`.

```sh
npm ci
npm run build:cloudflare
npm run check:cloudflare
npm run test:cloudflare
npm run dev:cloudflare
```

The public-site Worker preview is at `http://127.0.0.1:5188`. With no production settings, its editor intentionally remains closed. For tomorrow's complete editing demo, keep using `npm run editor:start` and `npm run dev:editor`, then `http://127.0.0.1:5187/admin`. Those local credentials cannot authorize a deployed Worker.

The Cloudflare build goes to `dist-cloudflare/`; the Vercel build still goes to `dist/`. Wrangler state, local secret files and generated bundles are gitignored. A dry run creates `.context/cloudflare-worker/worker.js` without uploading it.

## Connect the selected account

1. Sign in with `npx wrangler login`, then confirm the intended account using `npx wrangler whoami`. If several accounts are available, explicitly select its account ID for deployment. Keep control of the account with the client or agree who operates it.
2. Deploy a preview on a new `workers.dev` hostname first. The configured Worker name is `cutoff-gallery`; check that it does not identify an unrelated existing Worker before using it. Set the Cloudflare plan deliberately; no subscription has been purchased by this migration.
3. Publish the reviewed application changes to GitHub, then connect that code repository/branch to the Worker through Workers Builds. The connected branch must actually contain these changes. Select Node 24 (`NODE_VERSION=24`), build command `npm run build:cloudflare`, deploy command `npm run deploy:cloudflare`, and project root `/`.
4. Create a private content repository on `main`, initialize it with `scripts/seed-content.mjs`, and issue a fine-grained token scoped only to that repository with Contents read/write. The initialization and OAuth instructions in [editor setup](editor-setup.md) apply to both hosts. Never use the broad token from the local GitHub CLI.
5. Register the owner's GitHub OAuth application using the chosen canonical HTTPS origin and callback `https://YOUR-ORIGIN/api/auth/callback/github`. Use the owner's stable numeric GitHub ID for the allowlist. Do not assume the developer's account is the gallery owner.
6. Configure runtime and build settings separately, as below. Create a Workers Builds deploy hook for the connected production branch and save it as a Worker secret. The hook URL is a credential.
7. Redeploy, complete the remote acceptance checks below, then connect the final gallery domain. Update the exact canonical origin and OAuth callback together when the hostname changes. Keep the previous host available until this verification succeeds.

Workers Builds separates its build environment from Worker runtime bindings. The deploy script uses `--keep-vars` so runtime values entered in the dashboard survive later deployments. Secrets are never embedded in Vite variables. See [build configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) and [deploy hooks](https://developers.cloudflare.com/workers/ci-cd/builds/deploy-hooks/).

## Runtime settings

Set these in the Worker's Variables and Secrets. Use secret bindings for all credentials.

| Name | Value |
| --- | --- |
| `GALLERY_SITE_ORIGIN` | Exact canonical HTTPS origin, without trailing slash |
| `GALLERY_CONTENT_REPO` | Private repository as `owner/repository` |
| `GALLERY_OWNER_GITHUB_ID` | Authorized owner's numeric GitHub ID |
| `GALLERY_GITHUB_TOKEN` | Secret: content-repository token |
| `AUTH_GITHUB_ID` | OAuth application's client ID |
| `AUTH_GITHUB_SECRET` | Secret: OAuth client secret |
| `AUTH_SECRET` | Secret: random value of at least 32 characters |
| `GALLERY_DEPLOY_HOOK` | Secret: Cloudflare Workers Builds hook URL |

`GALLERY_DEPLOY_PROVIDER=cloudflare`, `ASSETS`, and `IMAGES` are configured by the checked-in Wrangler file. Do not copy any `GALLERY_LOCAL_*` binding to Cloudflare: the Worker refuses to enable its API if those settings are present. Disable branch preview builds until they have separate credentials and an isolated content repository; this project deliberately disables Worker version preview URLs.

## Build settings

The build needs its own `GALLERY_CONTENT_REPO` and secret `GALLERY_GITHUB_TOKEN`; runtime bindings do not automatically reach it. A separate read-only token for the same private content repository is preferable for the build. Set `NODE_VERSION=24` as a build variable. The build needs no owner OAuth secret, session secret or deploy-hook URL. Never prefix credentials with `VITE_`.

Cloudflare's Git integration supplies its deployment authorization independently of the content repository token. A manual `npm run deploy:cloudflare` requires an authenticated Wrangler session and access to the same content build settings. The command checks that its built publication is still the latest before upload. An outdated build is rejected and must be rebuilt.

That check does not serialize two already-running remote deployments. Before owner handover, exercise two rapid publications and a restore and confirm the final live marker is the newest intended version. Until hosted build ordering is proved, wait for **En ligne** between publications; use **Relancer le déploiement** if a later version stays pending. Never equate an accepted hook request with a finished deployment.

## Images and translation

The Worker validates image bytes with the Cloudflare Images binding; Git stores the originals. JPEG/PNG/WebP limits remain 3 MiB, 40MP, no animation, and EXIF orientation already applied. See [image validation and its decoder limitation](cloudflare-images.md).

Translation remains on-device. Cloudflare's per-file asset limit excludes a bundled 26.8 MB WASM fallback, so this build uses the package's exact pinned ONNX runtime from jsDelivr. The build checks the package version and fallback bytes before removing only that known oversized asset; unknown oversized assets fail the build. Model downloads still come from Hugging Face. Draft text is not sent to either service. Initial downloads require connectivity; browser caches can be evicted.

## Verification and remaining remote proof

Local checks have exercised the production Cloudflare bundle, public SPA routing, closed unconfigured editing, upload decoding through Wrangler's Images binding, and the translation review/apply/undo flow in both directions. Normal regression tests and the full Git editor workflow pass. Evidence is under `.context/cloudflare-*`; no live account was used.

`npm run test:cloudflare` runs the bundled production Worker inside real workerd, with external GitHub/build services simulated. It verifies owner and outsider sessions, origin checks, French/English and layout edits, revision conflicts, actual Images binding uploads, private original-image retrieval, fresh Worker/session persistence, publish/restore and deployed-version checks. It caught and fixed an actual runtime incompatibility: Workers requires `redirect: 'manual'` to refuse redirects instead of Node's `redirect: 'error'`. Unexpected redirects now fail the existing response checks without following the target or forwarding credentials. This proof does not perform GitHub's hosted OAuth flow or a real Cloudflare deployment.

The following are release acceptance checks on the actual configured hostname, not claims about local mocks:

- Complete GitHub OAuth as the owner; deny another account and anonymous draft/media requests, including direct API writes. Confirm private responses are uncached.
- Change an artwork's French/English copy, replace its image, crop it, and change a homepage section/layout. Check private desktop/mobile previews and independent museum ordering.
- Sign out and open a fresh session: saved draft persists, while anonymous visitors still see the previous publication and cannot fetch the uploaded draft image.
- Publish and observe the actual hosted build, matching live version marker, public content, and uploaded image. Test the real Images binding in the selected account.
- Redeploy the application without changing content. Confirm persisted content, login configuration and live marker remain correct.
- Restore the preceding publication and wait for its matching live version. Confirm unrelated pages and museum navigation/zoom still work.
- Exercise delayed/failed builds and rapid successive publications, then verify the newest intended publication is live and recovery does not require losing a draft.

## Cost and recovery

Budget **$5/month minimum ($60/year)** for Workers Paid, plus any metered excess, build/log charges, domain renewal and maintenance. Static asset requests are free; that does not make every service operation free. Do not promise the editor fits Free's CPU allowance before testing real production workloads. [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/).

Image validation does not require Cloudflare Images storage. The separate Images Free transformation allowance may cover this owner's uploads; verify binding availability and the selected account's allowance before activation. GitHub account/storage limits and translation CDN availability also remain dependencies. Configure usage alerts and review the effects of any account spending limit before enabling it.

Keep an independent private Git mirror containing content history and image blobs. Preserve client-controlled access to Cloudflare, GitHub, the domain and OAuth configuration. Normal content recovery uses editor History. Rotate runtime and build content tokens separately when they expire; replacing `AUTH_SECRET` signs existing sessions out. Recover a failed code deployment from Cloudflare's previous Worker version, then verify its public content marker. The private Git repository remains the durable source of content across deployments and hosting changes.
