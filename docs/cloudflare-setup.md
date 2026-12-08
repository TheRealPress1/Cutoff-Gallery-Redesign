# Cloudflare migration

**Email-login update, 8 December 2026:** the preview now uses Cloudflare Access email codes instead of GitHub sign-in. Zero Trust Free, the editor-only Access policy, runtime settings, and code are deployed. Real email sign-in and a private draft save passed; the client's email remains to be supplied and authorized. See [email editor access](email-editor-access.md) for the current configuration and verification. The GitHub login instructions below document the prior setup and recovery option; GitHub remains the content store, not a client account requirement.

Status on 30 November 2026: **public preview and owner editor verified** in the developer’s Cloudflare account at https://cutoff-gallery.therealpress1.workers.dev. Real GitHub owner login, private draft editing, a live publication, History restoration, unchanged-content redeployment, and hosted publication safeguards have passed. Setup credentials have been replaced and retired; repeated sign-in and a final real publication with their replacements also passed. The original gallery content remains live, with its history preserved. Client owner access and production-domain cutover remain separate handover steps. The current gallery domain and existing Vercel deployment are unchanged; no Workers paid plan was activated.

## Current preview and handover

- Worker: `cutoff-gallery`; public preview: `https://cutoff-gallery.therealpress1.workers.dev`; owner editor: `https://cutoff-gallery.therealpress1.workers.dev/admin`.
- Application: `TheRealPress1/Cutoff-Gallery-Redesign`, branch `TheRealPress1/cutoff-gallery-3d-redesign`. Workers Builds deploys this branch using Node 24, `npm run build:cloudflare`, and `npm run deploy:cloudflare`.
- Content: `TheRealPress1/cutoff-gallery-content`, **private**, branch `main`. The initial import preserved all nine publication records, Git history, and four original asset blobs. The hosted publish/restore proof added two history records and restored the original draft and public content, images, and layout exactly.
- Temporary owner: GitHub `TheRealPress1`, numeric ID `196794263`, verified through the real hosted OAuth flow. This is the developer’s demo access, not client access. The client’s GitHub identity remains to be supplied before authorizing the client.
- Hosted evidence: `.context/cloudflare-live-public-proof.json`, `.context/cloudflare-live-permissions-proof.json`, `.context/cloudflare-hosted-workflow-proof.json`, `.context/cloudflare-publication-gate-proof.json`, and `.context/cloudflare-post-rotation-proof.json`. The initial public audit’s unconfigured-admin responses are historical; the permission and workflow checks supersede them. See verification below for the completed checks and repeatable handover checklist.

The configured GitHub OAuth application uses homepage `https://cutoff-gallery.therealpress1.workers.dev` and callback `https://cutoff-gallery.therealpress1.workers.dev/api/auth/callback/github`. A fine-grained token accesses only the private content repository. Runtime secrets and separate build content credentials are installed, and the editor’s deploy hook has produced real Cloudflare Builds. Standard Wrangler OAuth handles manual deployment but returned 403 for the Builds configuration API; Builds was configured through the dashboard. Never substitute the broad local GitHub CLI token for gallery content credentials.

The current content token expires on **28 February 2027**. Replace it in both Worker runtime secrets and production build secrets before that date. Its scope remains Contents read/write for the private gallery content repository, with Metadata read-only. Replacing the session key invalidated earlier editor sessions; the owner signs in again through GitHub.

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

The public-site Worker preview is at `http://127.0.0.1:5188`. With no production settings, its editor intentionally remains closed. For the full local editing demo, use `npm run editor:start` and `npm run dev:editor`, then `http://127.0.0.1:5187/admin`. Those local credentials cannot authorize a deployed Worker.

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

The hosted editor also refuses another publication or restoration until its current publication matches the live marker. This server-side check and Git's revision check prevent competing owner publications; saving drafts and **Relancer le déploiement** remain available. An unavailable live marker fails closed without changing history. A failed deployment must be repaired and retried before publishing or restoring another version. Local demonstrations and an editor with no deployment connection retain their existing behavior.

This gate does not serialize independent manual/code deployments or retries of the same publication. Avoid overlapping those operations with owner publication. Before handover, verify that rapid owner publish/restore attempts are rejected while pending and that publishing resumes after **En ligne**. Never equate an accepted hook request with a finished deployment.

## Images and translation

The Worker validates image bytes with the Cloudflare Images binding; Git stores the originals. JPEG/PNG/WebP limits remain 3 MiB, 40MP, no animation, and EXIF orientation already applied. See [image validation and its decoder limitation](cloudflare-images.md).

Translation remains on-device. Cloudflare's per-file asset limit excludes a bundled 26.8 MB WASM fallback, so this build uses the package's exact pinned ONNX runtime from jsDelivr. The build checks the package version and fallback bytes before removing only that known oversized asset; unknown oversized assets fail the build. Model downloads still come from Hugging Face. Draft text is not sent to either service. Initial downloads require connectivity; browser caches can be evicted.

## Verification and remaining handover checks

Local checks exercised the production Cloudflare bundle, public SPA routing, closed unconfigured editing, upload decoding through Wrangler's Images binding, and the translation review/apply/undo flow in both directions. Normal regression tests and the full Git editor workflow pass. These local tests did not use a live account; hosted verification is recorded separately below. Evidence stays in the gitignored `.context/` directory.

`npm run test:cloudflare` runs the bundled production Worker inside real workerd, with external GitHub/build services simulated. It verifies owner and outsider sessions, origin checks, French/English and layout edits, revision conflicts, actual Images binding uploads, private original-image retrieval, fresh Worker/session persistence, publish/restore and deployed-version checks. It caught and fixed an actual runtime incompatibility: Workers requires `redirect: 'manual'` to refuse redirects instead of Node's `redirect: 'error'`. Unexpected redirects now fail the existing response checks without following the target or forwarding credentials. This proof does not perform GitHub's hosted OAuth flow or a real Cloudflare deployment.

On the actual `workers.dev` hostname, real GitHub OAuth reached the editor as the allowlisted developer owner. Separate signed-session permission checks denied anonymous and non-owner draft, media, and history access and verified fresh-session persistence. The public browser audit passed French/English raw HTML and metadata, closed interviews, redirects, 404s, photographer navigation, and desktop/mobile museum navigation and zoom. These artifacts distinguish real OAuth observation from synthetic-session API tests.

The hosted workflow proof passed a real image upload, French/English artwork and SEO edits, crop/layout changes, private desktop/mobile preview, and a fresh session reading the saved draft. Unrelated works and independent museum ordering remained unchanged. Writes without the required origin or editor header returned `403`; unpublished originals returned `401` to anonymous visitors. The public site stayed unchanged while the draft was saved. A real Cloudflare Build then published matching content, image derivative, layout, and live version marker. History restoration produced a second real build, restored the original draft/public document exactly, and retained all 11 history records. No unexpected server or CPU-limit errors were recorded.

Credential rotation, repeated real GitHub sign-in, and the final same-content publication with replacement credentials all passed. The hosted guard and unchanged-content redeployment checks also passed, as recorded below. Repeat relevant checks after authorizing the client or moving to the client’s account. The reusable release acceptance checklist is:

- Complete GitHub OAuth as the owner; deny another account and anonymous draft/media requests, including direct API writes. Confirm private responses are uncached.
- Change an artwork's French/English copy, replace its image, crop it, and change a homepage section/layout. Check private desktop/mobile previews and independent museum ordering.
- Sign out and open a fresh session: saved draft persists, while anonymous visitors still see the previous publication and cannot fetch the uploaded draft image.
- Publish and observe the actual hosted build, matching live version marker, public content, and uploaded image. Test the real Images binding in the selected account.
- Redeploy the application without changing content. Confirm persisted content, login configuration and live marker remain correct.
- Restore the preceding publication and wait for its matching live version. Confirm unrelated pages and museum navigation/zoom still work.
- Exercise delayed/failed builds, confirm another owner publish/restore is rejected while pending, then retry and verify publication can resume without losing a saved draft. Separately check any overlapping manual/code deployment; the owner publication gate does not serialize those operations.

## Cost and recovery

Budget **$5/month minimum ($60/year)** for Workers Paid, plus any metered excess, build/log charges, domain renewal and maintenance. Static asset requests are free; that does not make every service operation free. Do not promise the editor fits Free's CPU allowance before testing real production workloads. [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/).

No Workers paid plan has been activated for this preview. The tested hosted workflow completed without observed CPU-limit errors, but that does not establish a permanent free-production guarantee or cover future traffic, build minutes, storage, maintenance, and provider changes. Confirm the client’s chosen plan and usage alerts at handover.

Image validation does not require Cloudflare Images storage. The separate Images Free transformation allowance may cover this owner's uploads; verify binding availability and the selected account's allowance before activation. GitHub account/storage limits and translation CDN availability also remain dependencies. Configure usage alerts and review the effects of any account spending limit before enabling it.

Keep an independent private Git mirror containing content history and image blobs. Preserve client-controlled access to Cloudflare, GitHub, the domain and OAuth configuration. Normal content recovery uses editor History. Rotate runtime and build content tokens separately when they expire; replacing `AUTH_SECRET` signs existing sessions out. Recover a failed code deployment from Cloudflare's previous Worker version, then verify its public content marker. The private Git repository remains the durable source of content across deployments and hosting changes.

## Final hosted safeguard check

Commit `0962d2f` deployed automatically from GitHub without changing the saved publication or owner configuration. A same-content publication then verified that immediate additional publish and restore requests return `409` without advancing Git history; draft saves still work. Its live marker matched the intended publication, and both public and private documents matched the original content exactly. Twelve historical versions were retained at that checkpoint. Evidence: `.context/cloudflare-publication-gate-proof.json`. Cloudflare GitHub installation access is limited to the application repository, and preview branch builds are disabled.

OAuth, content-token, session-key, and deploy-hook replacements are installed, and the superseded credentials have been retired. The old content token returns `401`, the old hook returns `404`, and the old signed session cannot read private content. Real GitHub login succeeds with the replacement OAuth secret; fresh owner sessions retain the original document while outsiders and anonymous visitors remain denied. A real build using the new hook and production build credential published the original content again, with a matching live marker and exact public/draft document comparisons. Thirteen history records are retained. `.context/cloudflare-post-rotation-proof.json` records the completed proof; no unexpected server errors were recorded. Temporary credential-entry services were closed after setup.
