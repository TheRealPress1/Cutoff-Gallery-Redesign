# Owner editor: setup and operation

The selected workflow keeps the editor at `/admin`, uses Auth.js for the owner’s GitHub login, stores drafts and publication history in a **separate private Git repository**, and publishes through the existing Vercel application. No CMS subscription or separate always-running server is required. The local proof is available; the production GitHub/OAuth/Vercel connection has **not been configured or verified**.

**Cloudflare migration:** a Worker adapter, build and deployment hook are now implemented and tested locally. Follow [Cloudflare setup](cloudflare-setup.md) for that hosting option instead of the Vercel-specific connection steps below. Account connection and remote verification remain outstanding; the current Vercel deployment is unchanged.

The current scope is one owner, the six existing artworks, and four existing homepage sections. The owner can edit artwork French/English copy and print specifications, replace photographs, adjust crop focus and brightness/contrast, select a sans/serif artwork text preset, reorder sections and photographs, and choose collection columns. Homepage and museum ordering are independent. Photographer profiles, navigation, global typography, new sections/artworks, free positioning, and 3D geometry remain code-managed.

## Run locally

Use **Node.js 24.x**, matching `package.json`.

```sh
npm ci
npm run editor:start
```

Keep that terminal running; in another terminal:

```sh
npm run dev:editor
```

Open **http://127.0.0.1:5187/admin**. Local development opens the editor directly, without a login screen. This shortcut requires a loopback development server and local Git storage; it is rejected in production and on Vercel. The API listens on `127.0.0.1:8098`; Vite proxies API, published content, and media requests. Use `127.0.0.1`, not `localhost`, so the configured origin matches.

To test the login screen, start the API with `GALLERY_LOCAL_AUTO_LOGIN=0 npm run editor:start` and use the generated credentials in `.context/editor-local.env`. That private file is gitignored and created with mode `0600`. The automated authentication tests continue to use explicit sign-in.

Content is persisted in the actual Git repository `.context/gallery-content.git`; restarting the application does not reset it. Generated local releases are under `.context/editor-release-*`. Local password login is explicitly prohibited on Vercel and in production mode.

Run the checks separately:

```sh
npm test
npm run test:editor
npm run build
```

A normal build with no content repository configured uses the initial published seed. To build from the local proof’s saved publication:

```sh
GALLERY_LOCAL_CONTENT_DIR=.context/gallery-content.git npm run build
```

## Connect production

These steps are still required. Use accounts and repositories the client can retain and recover independently.

1. Create a **private content repository**, separate from the application code. Keep its branch named `main`. Generate its initial `state.json` with `node scripts/seed-content.mjs /path/to/private-content-clone`, then commit and push that file to its `main`. The script will not overwrite existing state. Never make this repository public or attach it to GitHub Pages or a public deployment: it contains drafts and historical images.
2. Create a GitHub fine-grained personal access token restricted to **only that content repository**, with repository **Contents: Read and write**. Metadata read access is implicit. Give it an expiration and arrange renewal. Never reuse a broad CLI token, `gh auth token`, or a token that can write the application repository. Store it only in Vercel’s server/build environment. [GitHub token instructions](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens).
3. Register a GitHub OAuth application for owner sign-in. Set its homepage to the canonical production origin and its callback to `https://YOUR-DOMAIN/api/auth/callback/github`. The client needs a GitHub account. Obtain that account’s stable numeric GitHub `id` and authorize that ID, not an email or mutable username. This OAuth app handles identity; the separate scoped token handles content storage. [OAuth application setup](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/creating-an-oauth-app).
4. Connect the **application code repository** to the existing `cutoff-gallery-redesign` Vercel project and select its `main` as the production branch. Use build command `npm run build`, output `dist`, and Node.js **24.x**. The installed deployment CLI rejected the older project setting of `26.x`; the checked-in `engines.node: 24.x` also overrides Vercel’s project setting. [Node version configuration](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions).
5. Once the application repository is connected, create a Vercel Deploy Hook for its production `main` branch. Keep the generated URL private: possession of that URL allows deployment. Add the environment variables below and redeploy the application. [Deploy Hook setup](https://vercel.com/docs/deploy-hooks).

The exact names are also in [`.env.example`](../.env.example). Configure them for production; never prefix secrets with `VITE_` because those values are bundled into public JavaScript.

| Variable | Value |
| --- | --- |
| `GALLERY_SITE_ORIGIN` | Exact canonical HTTPS origin, without a path or trailing slash |
| `GALLERY_CONTENT_REPO` | Private content repository as `owner/repository` |
| `GALLERY_GITHUB_TOKEN` | Repository-scoped content token |
| `GALLERY_OWNER_GITHUB_ID` | Authorized owner’s numeric GitHub account ID |
| `AUTH_GITHUB_ID` | OAuth application client ID |
| `AUTH_GITHUB_SECRET` | OAuth application client secret |
| `AUTH_SECRET` | Cryptographically random secret of at least 32 characters |
| `GALLERY_DEPLOY_HOOK` | Private Vercel production Deploy Hook URL |

Owner login and authenticated draft previews must use the exact configured origin. Other Vercel preview domains cannot use these production credentials; provision a separate origin/OAuth configuration if an authenticated staging editor is needed. Never enable local credentials in production.

## Owner workflow and publication

The editor opens on the homepage canvas. **Pages** expands the list of site pages and photographer profiles. **Accueil** opens the visual section editor. The other pages open authenticated previews; Collection/Galerie link to their shared artwork controls. About and photographer biographies currently keep fixed copy/layout, stated explicitly in the preview. The page selector follows navigation within the preview, and **Retour** takes you back to the editing area you came from. The section outline starts collapsed to give the canvas more room; open it with **Sections**. Select a section directly in the page or in that outline; drag it to reorder, or use the position buttons. Click **Modifier la section** on the selected section to open its floating inspector for supported layouts, text and artwork order. Close the inspector to keep the whole page visible. The workspace follows Squarespace-style page/section editing conventions while preserving the deliberately limited gallery controls. Desktop and mobile use real 1280px and 390px iframe viewports. The shared header/footer stay visible but locked. Toolbar Undo/Redo works across content and layout edits within the current session; saved publication recovery remains in History. The saved-draft preview fills the available workspace, with its navigation panel hidden initially and a compact page/device toolbar. Expand it to fill the browser window; close with the top-right × or Escape (a gallery dialog handles Escape first). Desktop preview uses the available width, with a minimum 1280px viewport scaled to fit on smaller screens; mobile retains a true 390px viewport. Unsaved changes still require Save before appearing in this private preview.

Sign in at `/admin`, edit French/English content, upload a photograph, and adjust its crop. Uploads accept still JPEG, PNG, or WebP files up to **3 MiB**. Apply EXIF rotation before upload. Accepted bytes remain unchanged; the editor does not silently compress images. Crop focus affects marketing previews; the museum retains the whole photograph.

In **Œuvres**, use **Traduction automatique** to propose French-to-English or English-to-French artwork titles, locations, descriptions, medium, availability and print formats. Translation runs in a browser worker using quantized OPUS models through Transformers.js; draft text is not sent to a translation service. Public model files download from Hugging Face on the first use of each direction and are cached by the browser. That download requires connectivity and can be substantial; cache eviction can require another download. No translation API key or subscription is needed. This does not make the entire editor an offline application.

Existing target copy stays unchanged until **Appliquer la traduction**. Review names, artwork titles and specialist music terminology carefully; machine translation can mistranslate them. Artist names are copied unchanged. Cancel, ignore, edit after applying, or use toolbar Undo. Applying a proposal that has become stale is rejected to protect subsequent edits. Translation changes the draft only; save and publication remain explicit actions. Page-introduction copy and interface labels are outside this artwork translation control.

In **Informations du tirage**, edit medium/paper, one print format per line, and availability/framing in each language. The edition remains 30 prints. Choose DM Sans or Bodoni Moda for that artwork’s description/specifications. In **Rendu de la photographie**, brightness/contrast range from 50–150%, defaulting to 100%. Adjustments are reversible display settings; the original image bytes remain untouched. They propagate with the artwork across the homepage, collection, profile, inquiry, print viewer and museum; museum lighting is unchanged. Existing saved records receive neutral defaults.

Use **Enregistrer le brouillon** before previewing. Empty required fields are identified in French; empty lines in print formats are ignored on save. A local session left open overnight renews automatically after its first denied request, retaining unsaved edits. This renewal does not apply to production/manual login. The desktop/mobile preview shows the saved private draft. **Publier** records a publication and requests a Vercel deployment; a saved publication is not yet a live site. History restore creates another publication and deployment without deleting older versions. In local mode, **Publier localement** and **Restaurer localement** affect only the local site and history; the confirmation says so.

At build time the application reads one immutable content commit and copies only its selected published snapshot and referenced images into the public output. Unsaved edits and private drafts are excluded. The public `/content-version.json` marker must match the publication before the editor reports **En ligne**. The previous deployment stays live while a build is pending. If the marker does not advance, inspect the Vercel build and use **Relancer le déploiement** after fixing the cause; an accepted hook request alone does not prove deployment succeeded.

Before handover, verify on the canonical production domain: owner-only access, anonymous draft/image rejection, fresh-session persistence, desktop/mobile preview, publish completion, restored publication completion, and existing museum interactions. Local checks do not establish that the external production integration works.

## Recovery and costs

Keep an independent private Git mirror/backup of the content repository, including its full history and image blobs, and periodically test restoration. Maintain client-controlled access to GitHub, Vercel, the domain, and OAuth configuration. Recover normal content mistakes through the editor’s History; recover repository loss from the mirror before reconnecting the store. Do not rewrite or force-push content history during normal operation.

Rotate an expired or exposed content token in Vercel and redeploy. Rotate OAuth/deploy-hook secrets when needed. Replacing `AUTH_SECRET` and redeploying invalidates existing owner sessions. If the owner changes accounts, verify the replacement numeric GitHub ID and update the allowlist deliberately.

There is no required CMS subscription. Vercel builds, function execution, traffic, GitHub storage/account limits, and domain costs still apply; repeated publications run builds and image history grows over time. Check the actual project’s usage and spending controls rather than assuming the added editor costs nothing. [Vercel billing resources](https://vercel.com/docs/pricing).
