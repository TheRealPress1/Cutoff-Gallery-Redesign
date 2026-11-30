# Cut Off Gallery — owner editor proof

## Presentation audit — 29 November 2026, evening

Fixed the misleading Pages affordance: it now expands to Accueil, Collection, Galerie, About and all five photographer profiles. Accueil opens the section editor; other destinations open the real authenticated preview. Collection/Galerie expose the shared artwork-editing entry point. About and biography copy/layout are explicitly identified as preview-only; this audit does not claim a full Squarespace feature clone or add arbitrary page creation.

Canvas undo no longer remounts the editor, preserving selected section, device, zoom and open panels. Keyboard undo/redo shares application history while text fields retain native undo. The inspector accepts keyboard focus and Escape from either the iframe or host. Shared header/footer visibly explain their locked state. Artwork selection survives a round trip through preview.

Preview routes now follow in-site navigation, browser Back, page selection and profiles without unnecessary reloads. Loading, timeout, retry and authentication failures have visible recovery. Explicit page navigation clears profile-return overlays; normal profile Back still returns to its artwork. Full-screen Escape closes an existing gallery dialog before leaving full screen. Header/dropdown spacing passes320–1440px checks.

Saving catches missing/oversized bilingual fields with a French message and focuses the artwork field; blank print-format lines are ignored without mutating the unsaved document. Local publishing/restoring confirmations explicitly describe the local site. Expired local sessions renew and retry a denied request once, preserving unsaved edits; production/manual sessions never use this auto-login behavior.

Validation:45 unit tests passed, one opt-in integration suite skipped in the unit command; the separately executed real Git suite passed11 tests. Production build passed. Real production-built on-device translation passed both directions, review/apply, cancellation, stale protection and undo. Browser evidence includes `.context/check-editor-demo-navigation.mjs`, `.context/check-canvas-hardening.mjs`, `.context/check-squarespace-builder-stable.mjs`, and `.context/check-preview-hardening.mjs`.

The isolated full browser proof passed owner login, bilingual edits, original upload, crop, typography, brightness/contrast, layout change, save, mobile/desktop preview, fresh session, publication and exact restoration with history. Anonymous drafts/images remained denied. Local expiry tests observed exactly401 then200 for write and read; manual expiry retained unsaved fields and did not retry or auto-login. Evidence: `.context/editor-demo-release-proof.json`, `.context/editor-demo-autologin-proof.json`, `.context/translation-proof.json`. HMR is disabled in the isolated proof server to prevent concurrent development reloads from affecting test edits. No active demo-store content was changed, and nothing was deployed remotely.

## Client annotations update — 29 November 2026

Translated the ten supplied annotated screenshots from 5 November. Added owner-editable bilingual print medium/formats/availability, a bounded sans/serif description/specification style, and reversible image brightness/contrast. Physical edition size remains 30. Display adjustments preserve original files and shared artwork identity, with independent homepage/museum order. Old snapshots default to neutral adjustments, sans text and localized availability; server validation rejects unsupported styles and out-of-range values.

The public collection now has a smaller Bodoni-style title, larger photos without outer grey mats, and larger serif navigation. The obsolete selected-works and print-detail labels were removed; the old museum slogan was already absent. Mobile labels are larger, a focused-photo tap opens the print dialog, and the landscape lens/composition are corrected. A newly discovered short-landscape modal clipping issue was also fixed.

Evidence: `.context/prove-client-controls.mjs` verifies new fields, typography preview, live image treatment in the page canvas, undo/redo, reset and reload without saving test content. The real Git workflow passes all 11 tests with the new presentation fields included in saved, published, rebuilt and restored documents. Browser checks at 390×844, 844×390 and 740×390 passed tap, zoom, swipe, Close and overflow checks. A non-neutral Three.js shader rendered successfully: sampled photo pixels changed while wall pixels stayed identical. Evidence JSON: `.context/client-controls-proof.json`, `.context/museum-client-proof.json`, `.context/museum-photo-adjustments-proof.json`. Translation was retested in both directions using the actual built worker with the newly added print fields. No production deployment was made.

The current public site identifies itself as Squarespace and exposes built-in cookie-banner configuration. The user subsequently confirmed Squarespace as the actual platform and approved Bodoni Moda (self-hosted OFL). The editor now follows official Squarespace 7.1 references: left Save/preview/undo controls, centered Accueil/private-draft status, monochrome sidebar, broad canvas, blue selection outlines and contextual Modifier la section controls. `.context/check-squarespace-builder.mjs` passed real 1280/390 iframe widths, correct contextual inspector selection, grid presets, section drag/move, text editing, undo and clean reload. Screenshots: `.context/squarespace-editor-desktop.png`, `.context/squarespace-editor-section-clean.png`. The owner’s private editor mode remains unobserved; a full one-to-one Fluid Engine feature match is not established. No proprietary webfont was copied.

Hosting research: Vercel Hobby is not for commercial use; Vercel Pro starts at $20/month before usage/tax. A Cloudflare port is a cheaper candidate ($5/month paid Workers base or a conditional free tier), not a completed deployment. Domain renewal, maintenance and any future newsletter/analytics services are separate. Current replacement-source audit found no optional analytics/advertising SDK; consent needs depend on the integrations retained. Research and sources: `.context/hosting-cost-research.txt`, `.context/editor-reference-comparison.txt`, `.context/cutoffgallery-cookie-evidence.json`.

## Visual editor and on-device translation update — 29 November 2026

The owner requested a stronger Wix-style editing experience and confirmed on-device translation. The editor now starts on a central homepage canvas with a section outline, context inspector, compact toolbar, session undo/redo and real desktop/mobile iframe sizes. It retains the existing section/preset boundaries below.

Browser verification passed actual 1280px/390px iframe widths, mobile responsive columns, clicking a section to select its inspector, dragging a section to reorder it, grid presets, bilingual introduction editing, undo and clean reload. No proof edits were saved or published. Screenshots: `.context/editor-builder-clean.png` and `.context/editor-builder-clean-mobile.png`.

The actual production-built translation worker was tested in Chromium, serving `dist` assets while retaining the local authenticated API. Both French-to-English and English-to-French generated real translations. The test verified review before replacement, applying the proposal, artist-name preservation, toolbar undo, cancellation and retry, and rejection of a proposal after its target copy changed. There were no browser errors or external POST requests. Evidence: `.context/prove-auto-translation.mjs`, `.context/translation-proof.json`, `.context/editor-translation-review.png`. This is local production-bundle evidence, not a Vercel deployment claim or a Safari/Firefox compatibility certification.

`npm test`: 36 passed, one opt-in Git integration suite skipped. The three added tests check bounded long text, sentence/paragraph preservation, and no loss of the final paragraph. The existing separately run Git workflow results remain below. Production build passed; package audit reported zero vulnerabilities. Translation model/runtime assets are loaded only on demand from the admin translation action. Each direction downloads a public model initially; input copy stays in the browser. Review specialist terms and proper names before applying.

## Evidence and decision boundary

Acceptance criteria were written before the editor and backend were implemented, on 29 November 2026.

**Latest architecture direction:** the user subsequently clarified that editing should use the existing GitHub/Vercel workflow, with Publish triggering a redeployment. The implemented local proof now uses Git content storage and Auth.js; the proposed production connection uses a separate private content repository and Vercel functions. The earlier PocketBase results are retained below as evaluation history, not evidence for the replacement. No production GitHub OAuth connection or Vercel publication has been verified.

**Confirmed by the owner’s representative:** the editor must live inside the site, use self-hosted services, and support section reordering, preset layouts, and image cropping. The site must retain its existing design and museum behavior. The required proof is one owner editing an existing artwork in French and English, replacing its image, changing the homepage composition, previewing, publishing, and restoring a version.

**Not observed:** no recording or live session of the client performing edits in his current builder was supplied. We have not measured his task completion time, seen his mistakes, or established which labels he finds intuitive. “Wix-like” is a description of the desired independence, not evidence that unrestricted positioning is needed. Before client handoff, observe him perform the three tasks below without assistance and record completion, errors, recovery, and questions. Do not substitute our successful demo for that usability evidence.

1. Correct an artwork title and description in both languages.
2. Replace its photograph and adjust the homepage crop without cropping the museum print.
3. Move a homepage section, choose a grid layout, preview, publish, then restore.

**Repository evidence before implementation:** `src/data/artworks.js` owns six artworks and image dimensions; `src/data/photographers.js` owns profiles; `src/data/translations.js` overlays French text. `HomePage.jsx` selects and orders works using array positions. `App.jsx` holds the selected/viewed position, and `GalleryScene.jsx` constructs the room from its artwork list. The production build is static Vite output. There was no authentication, durable draft store, or publishing service.

## Editing boundaries

The first proof serves one owner and the existing catalogue. Editable content includes bilingual artwork copy and replacement photographs. Editable composition includes ordering the existing homepage sections, selecting supported grid column counts, and choosing an image focal point. Homepage and museum artwork ordering are separate lists of stable artwork IDs.

The shared artwork record supplies the collection, details, photographer’s works, inquiry context, and museum labels/textures. A title or replacement photo changes everywhere that artwork appears after publishing. A homepage crop or section order affects only that page. The artwork ID, photographer relationship, original source links, and unrelated records remain stable.

The initial proof does not expose arbitrary CSS, absolute positioning, a 3D room designer, new artwork/photographer creation, commerce, multiple editorial roles, or collaborative editing. Header, footer, visual tokens, museum camera controls, lighting, framing, and responsive behavior remain application components. Any missing editing operation must be documented instead of represented by a non-working control.

## Foundation evaluation

| Choice | Fit for this repository | Ownership and recurring obligations |
| --- | --- | --- |
| Puck + Auth.js + private Git content repository | Puck keeps existing React components; Auth.js handles the owner session; a small Git adapter stores draft, history and original media together. Vercel builds copy only the selected publication. Fits the existing Vite application and the clarified GitHub/Vercel operating preference. | No separate managed CMS or database. Requires private repository ownership, a restricted repository credential, configured owner OAuth, and an independent repository mirror. Builds, functions, storage growth and account plans determine cost. |
| Decap CMS | Established Git-based content editor with forms, custom previews and a branch/PR editorial workflow. Strong option for record editing. Reusing the existing live homepage as a visual section canvas would still require custom widgets/preview integration; its standard publication unit is an entry rather than this gallery's combined catalogue/layout snapshot. | Open source and compatible with static hosting. Still needs Git authentication, draft-repository privacy, preview protection and backup ownership. Prefer it if the client finds forms sufficient; do not build extra canvas controls merely to resemble Wix. |
| Puck core + PocketBase | Puck renders existing React components and supplies visual section editing. PocketBase supplies native authentication, uploads, SQLite persistence, and an API in a standalone executable. This retains Vite and Three.js. Gallery-specific snapshot validation, publishing, and rollback are the limited custom backend logic. | Self-hosted application and local data/files. Puck core is MIT; PocketBase is MIT. No required managed editor/CMS subscription. Hosting, persistent disk, independent backups, email delivery if enabled, and maintenance still have costs. |
| Payload | Provides a richer CMS, auth, access control, media, preview, and versioning foundation. Its current architecture uses Next.js, so this Vite project would need a separate Next.js CMS application or a framework migration, plus database/deployment work. | Its core is MIT and self-hostable; paid extensions are separate. More built-in CMS behavior, but a larger integration and operating surface for this single-owner proof. |

**Evaluated prototype:** Puck/PocketBase was the initial choice under a literal interpretation of self-hosted storage. It proved the local workflow without changing Vite or Three.js, but requires a persistent backend host that the user's later GitHub/Vercel clarification avoids. PocketBase explicitly warns that pre-1.0 releases can require manual migrations and are not recommended for production-critical applications. It remains an alternative, not the current production recommendation.

**Selected proof:** Puck supplies the visual rearrangement and preset-layout controls the user confirmed, while Auth.js supplies established authentication behavior. The custom layer is limited to gallery schema validation, atomic snapshot/image persistence in Git, publication materialization and recovery. This choice keeps the current design and 3D components and serves one owner. Decap would reduce custom CMS infrastructure if forms and collection previews satisfy the client; observing the client remains the decision check before expanding this system.

No hosting service has been purchased and no monthly infrastructure price is asserted. PocketBase would need a persistent server and backup destination; the current static Vercel deployment alone cannot run it. A Git-backed editor instead uses repository storage and serverless authorization, with Vercel builds/functions and repository/media growth as its operating considerations. Exact additional charges depend on the connected accounts' plans and actual use. Client ownership means possession of source, content/image history, deployment instructions, and owner account recovery access—not simply access to the admin screen.

References checked on 29 November 2026: [Puck React editor and MIT core](https://puckeditor.com/docs/editor/overview), [PocketBase architecture and maturity warning](https://pocketbase.io/docs/), [PocketBase license](https://github.com/pocketbase/pocketbase/blob/master/LICENSE.md), [PocketBase deployment and backups](https://pocketbase.io/docs/going-to-production/), [Payload architecture](https://payloadcms.com/docs/getting-started/what-is-payload), [Payload core license](https://github.com/payloadcms/payload/blob/main/LICENSE.md), [Payload deployment requirements](https://payloadcms.com/docs/production/deployment).

Git-editor references: [Decap overview](https://decapcms.org/docs/intro/), [Decap editorial workflows](https://decapcms.org/docs/editorial-workflows/), [Decap custom previews](https://decapcms.org/docs/customization/), [Auth.js architecture](https://authjs.dev/getting-started), [Auth.js authentication/session callbacks](https://authjs.dev/reference/core).

## GitHub/Vercel architecture gates

The selected implementation keeps Puck and the shared document. A separate private content repository stores `state.json` and original uploaded images; its history retains the draft and immutable publications together. Publishing commits a new selected publication in this content repository and requests a fresh Vercel build of the application. The application source repository is separate and is not edited by content operations. The build materializer copies only the selected published document and its images into the public site. A server-side Auth.js session restricts repository operations to the configured gallery owner. Repository credentials stay server-side.

The local implementation is verified below. Its remote production connection still has these gates:

1. **Private repository and private draft delivery.** A public Git repository makes its draft branches and image blobs public. A private repository alone is insufficient if Vercel builds a publicly accessible draft deployment. Disable automatic deployment of the editor draft branch or demonstrate that every preview route and asset URL is covered by deployment protection. Keep draft images out of the public production build. Vercel normally builds branch pushes; [Git deployments](https://vercel.com/docs/git) and [deployment protection](https://vercel.com/docs/deployment-protection) are separate controls.
2. **Authorization and CSRF.** Every draft, upload, publish, history, and restore request must validate a server-issued session and fixed allowed owner identity. Login must validate OAuth state; mutations must enforce same-origin/CSRF protection. A successful GitHub login by another account grants no editing access. An app or narrowly scoped repository credential is preferable to a credential that can change unrelated repositories.
3. **Whole-snapshot concurrency.** Save, upload, publish and restore include the expected content commit SHA. Create a commit containing validated state and any new assets, then advance the content branch without forcing it. [GitHub's reference update API](https://docs.github.com/en/rest/git/refs) supports refusing non-fast-forward updates; do not turn that safeguard off to simplify conflict handling. The local adapter additionally checks the exact expected Git ref in its update operation.
4. **Honest publication state.** A commit accepted by GitHub is not proof that visitors see it. Report queued/building/failed separately from live, retain the existing working deployment on failure, and identify the production content commit in the built site. The proof must compare preview against the successfully deployed commit, not merely the latest repository head.
5. **Images within real platform limits.** The proof accepts a single JPEG, PNG or WebP up to 3 MiB, decodes it to reject corrupt files, and retains the original bytes. Larger source files are rejected rather than silently recompressed. The usual Vercel function request limit is 4.5 MB; a [20 MiB inbound-body beta introduced on 20 November 2026](https://vercel.com/changelog/vercel-functions-now-support-request-bodies-up-to-20mib) requires explicit opt-in and 4 GB performance memory. This implementation does not rely on that beta. Test the largest supported upload and private image response through the actual Vercel deployment.
6. **Restore content without reverting application code.** Restore an earlier validated gallery document and its images as a new content commit on the current application revision. Preserve unrelated source changes. A repository mirror or independent archive must retain historical image objects as well as JSON; a current-branch ZIP alone does not preserve unpublished drafts or publication history.

All twelve acceptance criteria below still apply. For this architecture, A09 means a new Vercel deployment reads the committed content and assets, and A10 means recovery from repository/content history into an isolated checkout. Local owner/non-owner API tests, stale-commit tests, deploy-failure handling and Git recovery have been repeated against this implementation. The local browser editing workflow has also passed, as recorded below. A real successful Vercel deployment remains a separate evidence gate. The PocketBase result is not transferable evidence for these properties.

## Minimal content and publication model

The persisted unit is a schema-versioned gallery document. Draft edits never mutate the published document.

| Field | Purpose |
| --- | --- |
| `schemaVersion` | Explicit content format version for future migrations. |
| `artworks[]` | The six existing stable IDs, photographer relationships, image reference/dimensions, and `translations.fr` / `translations.en` copy. A shared record is not duplicated into each page. |
| `artworks[].crop` | Homepage focal point (`x`, `y`); does not alter the source file or crop the framed museum print. |
| `home` | Puck document containing the known Hero, Marquee, Collection, and Introduction blocks. Each block has a stable ID. Hero/Collection refer to artwork IDs; Collection permits the supported 1/2/3-column variants. |
| `museum.artworkIds` | Independent order of all six artwork IDs. |

The existing Justice homepage-only slide is a presentation asset, not an invented seventh artwork or photographer record. Existing photographer biographies remain application content in this proof; the editor does not expose profile editing or creation. Shared artwork edits still appear correctly on the photographers’ existing work lists.

The server keeps a draft revision, immutable published snapshots, and one current published version. Save, publish, and restore check the expected revision so an old browser tab cannot silently overwrite newer work. Publication validates the whole snapshot and changes the published pointer atomically. Restore creates a new publication from an earlier snapshot; it does not erase history. Images are retained while referenced by a draft or published history so rollback restores image references as well as text and layout.

Uploaded draft images must require authorization. An image becomes publicly readable only when published; previously published images are not promised to become private again. Public responses must contain only the current publication, not drafts, history, credentials, or editor internals. Native backend collection APIs must not bypass these rules.

## Acceptance criteria

| ID | Required outcome | Independent evidence |
| --- | --- | --- |
| A01 | An owner can sign in; guests cannot create owner accounts or mutate content. | Native auth/API requests; anonymous requests to every write route and direct collection route fail. |
| A02 | Draft text, history, and unpublished uploaded images stay private. | A separate unauthenticated HTTP client cannot read them; draft responses use non-public caching. |
| A03 | Bilingual edits preserve artwork identity and every unrelated record. | Read the saved document in a fresh authenticated session and compare unchanged records/IDs with the initial snapshot. |
| A04 | Homepage section/grid/crop changes do not reorder the museum or crop the print image. | Document comparison plus desktop/mobile previews and a museum check. |
| A05 | Publishing switches all shared representations to one complete version. | Public read matches saved draft; a fresh anonymous browser shows the same title/image/layout as preview. |
| A06 | Stale and invalid saves cannot overwrite good content. | Direct requests with an old revision, duplicate/unknown IDs, unsupported sections/layouts, or invalid asset references are rejected; the latest state remains unchanged. |
| A07 | Publish and restore are owner-only, atomic, and versioned. | Requests return a new version; public content changes completely; prior snapshots remain intact; stale restore fails. |
| A08 | Restore recovers text, translations, layout, crops, and image references together. | Compare restored public document against the selected historical snapshot and fetch its referenced image. |
| A09 | Published content and uploaded media survive process restart and rebuilding/redeploying the frontend. | Stop and restart the backend using the same data directory; rebuild/copy frontend assets; compare public version/document/image bytes. |
| A10 | A backup can recover content and images on an isolated instance. | Restore a consistent data backup into a new directory and compare the published snapshot and media bytes. |
| A11 | Existing gallery interactions and unrelated screens still work. | Existing gallery tests plus browser checks for homepage, collection, artwork detail, profile, About, and museum in both themes/languages. |
| A12 | The owner understands and completes the three representative tasks without code or coaching. | Observed client session. This cannot be claimed from developer testing. |
| G01 | Git-backed drafts and uploads stay private and cannot enter production by a build side effect. | Anonymous API/asset requests fail, and freshly materialized production output contains neither unpublished text nor unpublished image files. |
| G02 | Publish distinguishes a saved commit from a successful deployment. | Hold or fail a deployment while the prior public content/version remains intact; report pending/failed truthfully, then confirm live only when the served content version matches. |
| G03 | Git conflicts preserve both saved work and unrelated application changes. | Two requests based on the same SHA cannot both overwrite state; restore only content/images while a newer unrelated application file remains unchanged. |
| G04 | Authentication checks owner identity server-side and rejects CSRF. | Valid non-owner session and cross-origin mutations fail; local credentials are unavailable on production/non-loopback origins. |
| G05 | Repository history can recover publication without the original runtime. | Clone/mirror all refs into a new local store, sign in afresh, rebuild the publication, and compare content and image hashes. |

## Git-backed verification record

Run the explicit, isolated integration proof with:

```sh
RUN_GIT_EDITOR_TESTS=1 node --test tests/gitEditor.test.js
```

The package shortcut is `npm run test:editor`.

The test creates a temporary bare Git repository and random in-memory credentials under `.context/git-editor-proof-*`. It runs the actual local HTTP bridge, Auth.js callbacks/cookies, gallery API, Git storage and publication materializer. It does not contact GitHub, provision resources, or deploy to Vercel. Normal `npm test` skips this opt-in integration proof.

On 29 November 2026, **nine integration scenarios, their parent test and one OAuth identity regression passed (11 Node tests)**. Latest result: `.context/git-editor-proof-4QHFD0/result.json`.

- An owner signs in through Auth.js. Invalid credentials, anonymous requests, malformed sessions and valid encrypted sessions for a different identity cannot read or mutate drafts/history. The session cookie is HttpOnly and SameSite=Lax. A signed non-owner session is also rejected under the production GitHub configuration.
- Loopback credentials cannot be configured on a remote origin, in production, or on Vercel. Cross-origin writes and writes missing the editor request header fail. These checks do not substitute for a real OAuth callback test.
- The OAuth identity regression checks the exact helper used by authentication callbacks: GitHub authorization uses its stable `providerAccountId`, even when Auth.js assigns a different internal user UUID; an internal UUID that happens to match the owner cannot authorize another GitHub account.
- Unpublished uploaded images require owner cookies, preserve their exact bytes, and do not appear in generated public files. Corrupt, oversized and stale-revision uploads fail. Rebuilding with edited private text still emits the previous public document.
- French/English edits, source image replacement, homepage focal point, section order and grid variant survive a fresh authenticated session. Unrelated artwork records, photographer identity and museum order are unchanged.
- Invalid documents fail without changing the saved draft. Two competing writes using the same revision produce one success and one conflict; the successful document remains intact.
- A held deployment reports pending while the previous publication remains public. An injected deploy failure reports failed and retains the same public content. Retry materializes the selected complete publication and reports live only when the public version matches.
- A second publication and a restore retain all historical versions. Restore recovers bilingual copy, layout, crop and the original image bytes together, and preserves an unrelated file independently committed after the earlier publication.
- A separate Node process materializes the stored publication; a fresh Vite frontend build contains that publication and its referenced image, excludes a later private upload, and retains the published version marker. Recreating the server/store still reads the saved draft.
- A Git mirror restores draft, publication history and original images in a different directory without the original runtime. Signing in with a new session secret works; the prior session no longer grants access.

The initial run found that an Auth.js redirect response had immutable headers, causing an incorrect 500 response for invalid credentials. The handler now clones the response before adding cache headers, and the denial scenario passes. This is evidence that the test exercised an actual failure path rather than only the happy path.

**Limits:** GitHub's remote API adapter, real GitHub OAuth, deployment-hook credentials, Vercel's upload limits and successful remote build are not proven by this local test. The injected pending/failure cases validate the gallery's response and retention behavior; they do not simulate every Vercel failure mode. A delayed remote build is reported as not live with a link/instruction to inspect Vercel, not automatically diagnosed as a known build failure. Browser evidence is recorded separately below; the actual client's unaided tasks remain unobserved. The proof also does not establish billing or backup scheduling.

## Local browser workflow evidence

The Chromium workflow in `.context/browser-editor-proof.mjs` passed with its result saved to `.context/browser-ui-state.json`. It used the owner interface to sign in, edit both languages' title/description, upload an original JPEG, set the crop focal point to 35, choose three collection columns, reorder sections, and save the draft. Independent guest requests returned 401 for the draft and its unpublished image, while the public document stayed unchanged.

The owner opened desktop and 390-pixel mobile iframe previews, published through the UI confirmation, and a fresh anonymous browser displayed the edited title and a computed three-column collection layout. Restoring the original publication through the history UI returned the complete public document to the earlier snapshot. No JavaScript page errors were recorded. These are automated developer observations, not an observed client usability session.

Evidence files are `.context/editor-layout.png`, `.context/editor-desktop-preview.png`, `.context/editor-mobile-preview.png`, `.context/editor-published-proof.png`, `.context/editor-history.png`, and `.context/editor-artwork.png`. The desktop and mobile captures were inspected with the photograph fully rendered. The desktop capture waits for image decoding and painting before recording the preview.

A separate browser smoke check passed with its result in `.context/browser-museum-proof.json`: a real 3D canvas rendered; Arrow Up focused the artwork; Arrow Down returned to the room; moving to the next artwork and focusing it worked; About and Collection opened; an artwork detail dialog opened and closed; dark/light themes and English copy switched. No JavaScript page errors were recorded. Screenshots are `.context/editor-museum-preserved.png` and `.context/editor-site-preserved.png`. This is targeted regression evidence, not an exhaustive tour of every camera gesture or screen.

The extended smoke check also verified that an inquiry retained its Daft Punk artwork context and that Cyril Villemain's photographer page listed Daft Punk and returned correctly to the prior view, again with no JavaScript page errors.

A local Vercel build completed and emitted the Node 24 function for `api/index.js`; `.vercel/output/functions/api/index.func/.vc-config.json` confirms `nodejs24.x`. The Vercel development runtime also served `/api/gallery/config` with HTTP 200 and an unconfigured GitHub provider, while `/api/gallery/draft` failed closed with HTTP 503. The runtime response identified Vercel, confirming these requests reached its function rather than the Vite development proxy. These checks verify packaging and local API rewriting. They do not prove a deployed Vercel request, real GitHub login, or remote publication.

## Earlier foundation experiment

A PocketBase prototype independently passed private draft, native API authorization, publication, version restore, frontend rebuild, restart and isolated backup recovery checks. Its final local evidence is `.context/editor-api-proof-TkNKkJ/result.json`. It was superseded after the user clarified the GitHub/Vercel requirement, and its server/runtime is not part of the selected shipping architecture. Its successful tests do not prove the GitHub adapter, OAuth or Vercel deployment.

## Ownership, operation and recovery

The owner needs control of the application repository, private content repository, Vercel project and OAuth application. Keep the repository write credential, OAuth secret, session secret and deploy-hook URL in server/build environment variables. Do not put them in Vite-prefixed variables, public JSON, client bundles or Git. Configure the stable GitHub account ID of the gallery owner; account email or display name is not a sufficient authorization identity.

The content repository is not a Vercel site source. It contains private drafts and original images, so do not connect it to automatic public deployments or enable Pages. The gallery's production build fetches only its selected publication. Verify repository visibility and permissions before connecting real content. Keep the application source and content credentials narrowly scoped so content edits cannot change application code.

Retain an independent `git clone --mirror` backup of the content repository, including image objects and publication history, and periodically restore it into a separate location. A source-code backup alone does not recover edited content. The local proof rehearses mirror recovery; it does not create an off-site backup schedule. Account recovery uses the owner's GitHub recovery options and the administrator's ability to rotate OAuth/session/repository credentials. Rotating the session secret invalidates existing sessions.

Do not treat a Git commit or accepted deploy hook as a live publication. The generated `content-version.json` identifies the content actually being served. A failed build must leave the prior successful deployment in place; retry after fixing its cause. Vercel documents cancellation of earlier deploy-hook jobs for repeated requests for the same application version, but rapid publish/restore ordering still needs verification in the actual project. See [Vercel deploy hooks](https://vercel.com/docs/deploy-hooks).

Before production handoff, connect and verify the private content repository, owner OAuth callback and ID, restricted repository credential and Vercel deployment hook. Repeat the full owner workflow on the actual domain, including a fresh session, the largest supported upload, a failed/retried build, restore, and unauthorized draft/image requests. Observe the client doing the three representative edits. No server purchase, managed CMS subscription or recurring-cost amount is implied by the local proof.
