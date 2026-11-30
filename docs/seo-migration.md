# SEO and content migration

Status on 30 November 2026: implemented and verified locally, including a real local Git-backed owner workflow, and deployed at https://cutoff-gallery.therealpress1.workers.dev in the developer’s Cloudflare account. Public desktop/mobile checks, real GitHub owner login, private draft editing, a real Cloudflare publication, History restoration, unchanged-content redeployment, and hosted publication safeguards have passed. Setup credentials have been replaced and retired; repeated sign-in and a final real publication with their replacements also passed. No Google Search Console access or indexation has been verified by this implementation. Client owner access and production-domain cutover remain separate handover steps; the current production domain is unchanged.

This guide describes the current version 2 content/editor scope. It supersedes the older six-artwork, fixed-biography, 30-print assumptions in [editor setup](editor-setup.md). [The original editor proof](editor-proof.md) is historical evidence for the earlier scope; the verification below covers this migration. Use [Cloudflare setup](cloudflare-setup.md) for account configuration, authentication, publication, and recovery.

## Source content and editorial decisions

The import uses the gallery’s actual French and English page HTML saved under `.context/seo-source-audit/`. It retains the published artwork titles, metadata, biographies, interviews, edition sizes, and print specifications. The client’s approved recap supplies Collection metadata where the original `/collection` resolves to the homepage, and the approved main-image descriptions. The later unconfirmed Daft Punk metadata proposal was not applied. These choices preserve the existing editorial baseline rather than treating every recommendation in the recap as approved copy.

The catalogue contains eight artworks, seven photographers, six full bilingual interview records, and seven site pages. Two Cyril Villemain interview bodies differ, so both are preserved instead of merging away their differences. The Foc Kan interview remains unfinished; no missing text was generated. Phoenix has no imported interview. The source inventory records 6,400 French interview words including questions, using the importer’s counting method; this differs from the earlier recap’s count and is not an SEO performance metric.

| Artwork | Year | Edition | Artist proofs |
| --- | --- | --- | --- |
| Daft Punk — DJ set | 1996 | 25 | 2 |
| Daft Punk — Untitled | 1996 | 25 | 2 |
| DJ Mehdi, Pedro, Thomas & Friends | 2011 | 25 | 2 |
| Justice — Justitia Et Vis Divina | 2006 | 23 | 2 |
| Dee Nasty | 1985 | 15 | 2 |
| David Guetta — Wild Rave Party | 1991 | 10 | 2 |
| Phoenix | 2023 | 12 | 2 |
| Kendrick Lamar | 2014 | 10 | 2 |

Existing selections for the original six artwork images are retained. Justice and David Guetta use official public-source derivatives, with no enlargement and a 2,000px longest-side ceiling. Exact source technical descriptions, including Phoenix’s Fujifilm silver gelatin process, are preserved. No prices, remaining stock, shipping promises, reviews, or physical exhibition address were invented.

`src/data/catalogue-import.json` contains the runtime seed content. `src/data/catalogue-import-sources.json` records provenance separately: source URLs, HTML hashes, interview inventories, and original image references. It is not imported into the browser bundle. `scripts/import-gallery-content.py` and `scripts/import-gallery-content-images.mjs` reproduce the content and image import from the audit. The audit itself is local evidence, not a public asset or a backup of the owner’s content repository.

## Content ownership and editing boundaries

One shared artwork record supplies its identity, photograph, edition, print specifications, translations, and SEO wherever that artwork appears. Updating it affects the homepage, collection, artwork page, photographer’s selected works, museum, print viewer, and inquiry context. Homepage and museum order remain separate arrays; reordering one does not reorder the other. Photographer biographies and interviews have their own shared records. Page text, page metadata, social-image choice, and supported homepage section layouts belong to their respective page.

| Record | Editable content |
| --- | --- |
| Artwork | French/English text, image and display settings, edition/artist proofs, print specifications, SEO title/description, image description |
| Photographer | French/English headline, introduction, biography paragraphs, portrait description, SEO title/description |
| Interview | French/English heading, quotation, complete body; existing source audio link remains available |
| Page | French/English heading/body and SEO title/description; social artwork selection |
| Homepage | Existing section order, supported layout variants, artwork ordering and crop/display controls |
| Museum | Independent selection/order; room geometry adapts to the selected works |

The editor remains intentionally limited to the existing gallery. New page types, arbitrary positioning, navigation structure, new catalogue identities, global design rules, and custom 3D geometry require code changes. The text controls do not create a freeform page builder. The existing section inspector and preset layouts preserve responsive behavior.

In **Référencement**, select a page, artwork, or photographer; choose French or English; edit the title and description. Artwork records also expose their image description. Page addresses are shown for reference and remain fixed to preserve existing links. The search preview is illustrative: search engines can rewrite their displayed titles and snippets. Artwork sharing images follow that artwork; page sharing images use the selected artwork.

In **Textes**, edit institutional pages, photographer biographies, and full interviews. Blank lines separate biography paragraphs. Interview content stays in the HTML while the accordion is closed, so opening it is not needed to retrieve the text. The two source SoundCloud links are ordinary external listening links, with no automatically loaded audio embed.

Automatic translation proposes changes for review before applying them to the draft. It uses the existing on-device browser worker; protected artist, photographer, venue, and brand names stay outside the translation model. Ignore, cancel, Undo, and stale-proposal rejection are supported. Human review remains necessary for art-market vocabulary and historical accuracy. First use downloads public model/runtime files using the existing translation setup; draft text is not sent to those download providers. This SEO work adds no translation subscription or outbound publishing service.

All of these controls use the existing Save → private desktop/mobile preview → Publish → History workflow. Saving changes the private draft, not the public site. A deployment request is not proof of a finished deployment: **En ligne** requires the public version marker to match the saved publication.

## Version 2 migration and recovery

`src/content/seed.js` creates the version 2 seed. `shared/gallery-document.cjs` validates both historical version 1 documents and version 2 documents without silently upgrading either. `src/content/migrate.js` provides the validated Node migration; `src/content/migrate-draft.js` supplies the same explicit transformation to the browser editor.

Migration preserves edited copy, selected images, crops, display settings, and distinct homepage/museum ordering. It corrects known prototype defaults and adds the two missing works. It is idempotent and does not mutate its input or historical publications. Restoring a historical version 1 draft exposes **Mettre à jour ce brouillon**; upgrading that draft does not publish it automatically.

For an existing local content repository, first make an independent private mirror containing all Git history and image blobs. Then inspect the dry run:

```sh
node scripts/migrate-editor-content.mjs --directory=.context/gallery-content.git
```

After the backup and dry-run result are reviewed, apply explicitly:

```sh
node scripts/migrate-editor-content.mjs --directory=.context/gallery-content.git --apply
```

The script preserves existing publication records, migrates the draft separately, and creates a new publication if the current one is version 1. Restart the local editor API afterward to load the new release. It does not update a remote content repository or deploy to Cloudflare. The local demo was upgraded using this process.

Schema validation rejects unsafe URLs, changed canonical artwork routes, invalid relationships, and oversized fields. Draft documents are limited to 1 MiB; interview bodies have a 60,000-character limit per language. SEO titles/descriptions are capped at 200/500 characters. These are storage limits, not search-engine ranking recommendations.

## URLs, metadata, and public output

Both language hosts retain the same paths. The configured canonical origins default to `https://cutoffgallery.art` and `https://en.cutoffgallery.art`; `GALLERY_PUBLIC_ORIGIN_FR` and `GALLERY_PUBLIC_ORIGIN_EN` provide explicit deployment overrides. Local preview supports `?lang=en`.

The eight preserved artwork paths are:

```text
/collection/daft-punk-lanfer-dijon-1996
/collection/untitled-1996-daft-punk-lan-fer-dijon-1996
/collection/dj-mehdi-pedro-thomas-friends-paris-2011
/collection/justice-paris-2006
/collection/dee-nasty-aubervilliers-1985
/collection/david-guetta-tunnel-de-la-defense-paris-1991
/collection/phoenix-aix-les-bains-2023
/collection/kendrick-lamar-los-angeles-2014
```

Institutional routes are `/`, `/collection`, `/gallery`, `/about`, `/contact`, `/conditions-generales`, and `/mentions-legales`. `/photographes` lists all seven photographers; their pages use `/photographes/<slug>`. Legacy fragment links remain compatible.

| Previous path | Permanent destination |
| --- | --- |
| `/collection/justitia-et-vis-divina-paris-2005` | `/collection/justice-paris-2006` |
| `/collection/justice-paris-2005` | `/collection/justice-paris-2006` |
| `/collection/mehdi-pedro-thomas-friends-paris-2011` | `/collection/dj-mehdi-pedro-thomas-friends-paris-2011` |
| `/photographers/<known-slug>` | `/photographes/<known-slug>` |

The build reads one immutable published snapshot and generates visible page HTML, metadata, sharing images, canonical links, reciprocal French/English alternates, locale sitemaps, and `llms.txt`. Closed interview text and photographer biographies are present in raw HTML. The React experience uses the same content. JSON-LD describes Organization, WebSite, VisualArtwork, and Person entities using the public facts; it does not assert unverified prices or reviews. Unknown paths return 404. Admin, private previews, and noncanonical preview hosts are excluded from indexing.

Uploaded originals and unpublished draft media stay in the private content repository. Public builds produce referenced derivatives capped at 2,000px on the longest side, without enlargement, and remove image metadata. Private source-image URLs are not exposed in the runtime catalogue. These measures limit unnecessary distribution but do not prevent copying of displayed photographs. No new blanket `noimageindex` or crawler-blocking policy was enabled.

## Verification performed locally

Evidence below is from 30 November 2026. Generated artifacts are stored under the gitignored `.context/` directory and are not published.

| Check | Result and evidence |
| --- | --- |
| Full automated suite | 70 passed, 0 failed, 2 conditional suites skipped in the default invocation; `.context/seo-final-tests.log` |
| Real Git editor suite | 11 passed when enabled separately; `.context/seo-git-proof.log` |
| Real Cloudflare Worker editor suite | 9 passed in workerd with simulated external services; `.context/seo-cloudflare-owner-tests.log` |
| Migration and content invariants | Source inventory, editions, interview preservation, idempotence, unchanged historical snapshots, retained edits/order, unsafe input rejection covered by `tests/contentMigration.test.js` |
| Owner browser workflow | 13 steps passed against isolated real local Git/API storage; `.context/seo-owner-workflow-proof.json` |
| Public browser audit | 56 checks passed with no recorded JavaScript errors, missing images, or tested mobile overflow; `.context/seo-public-pages-proof.json` |
| Built Cloudflare browser audit | French/English metadata, closed interview HTML, unknown-route 404, private preview denial, and mobile layout passed; `.context/seo-cloudflare-browser-proof.json` |
| Local Cloudflare host routing | Simulated French/English hosts, canonical output, reciprocal sitemaps, redirects, preview/admin exclusion, assets and 404 passed; `.context/seo-cloudflare-host-proof.json` |
| Actual on-device SEO translation | Review-before-apply, protected names, ignore, Undo, cancel, and stale-proposal guard passed in the built Cloudflare bundle; no server writes; `.context/seo-translation-proof.json` |
| Build checks | Standard build, Cloudflare build and bundle dry run completed; `.context/seo-final-build.log`, `.context/seo-cloudflare-build.log`, `.context/cloudflare-seo-dryrun.log` |

The local owner proof signs in, edits French/English SEO and image descriptions, edits an interview and artwork copy, replaces an image, changes crop/display settings, changes a layout preset and section order, saves, reloads, previews desktop/mobile, publishes matching content, starts a fresh authenticated session, and restores previous content/image/layout while retaining history. It checks draft/upload privacy and unrelated records, plus local session renewal without losing edits. Hosted verification is recorded separately below.

The public audit visits all eight artwork pages and seven photographer pages in both languages, plus the photographer index, About, Contact, and legal pages. It checks Back/Forward and profile links, tests 390px layouts, and exercises all eight museum works with approach, adjacent-work navigation, detail magnification, and return-to-room keys. Representative screenshots are `.context/seo-public-artwork-mobile.png` and `.context/seo-public-eight-work-gallery.png`.

For repeatable repository checks, use Node 24:

```sh
npm test
npm run test:editor
npm run build
npm run build:cloudflare
npm run check:cloudflare
npm run test:cloudflare
```

Do not interpret local canonical-host simulation as a request served by the real domains. The client’s recap reports previous Google indexation and Squarespace/Weglot changes; this project has not independently rechecked Search Console or demonstrated improved rankings, traffic, or enquiries. `llms.txt` and structured data provide machine-readable context without guaranteeing citations or rich results.

## Verification on the Cloudflare preview

The actual `workers.dev` hostname passed French/English raw-HTML and browser checks, closed-interview retrieval, permanent redirects, real 404 responses, photographer navigation, and desktop/mobile museum interactions. `.context/cloudflare-live-public-proof.json` records the initial public audit; its unconfigured-admin checks describe the earlier deployment and are superseded by the owner checks below.

Real GitHub OAuth reached the hosted editor as the temporary developer owner, `TheRealPress1`. Separate signed-session checks verified that anonymous and non-owner requests cannot read drafts, uploaded originals, or history, and that a fresh owner session retains the same saved content. Evidence: `.context/cloudflare-live-permissions-proof.json`. The signed-session tests alone are not OAuth-flow proof.

The hosted workflow in `.context/cloudflare-hosted-workflow-proof.json` passed bilingual artwork/SEO edits, a real image upload, crop/layout changes, unchanged unrelated works and independent museum order, private desktop/mobile preview, and persistence in a fresh authenticated session. Wrong-origin and missing-editor-header writes returned `403`; anonymous original-image access returned `401`. The public site stayed unchanged until a real Workers Build completed. Its live marker, French/English content, image derivative, and layout then matched the requested publication. A second real build restored the original draft and public content, images, and layout, with a matching live marker and all 11 history entries retained. The uploaded original remained private. No unexpected server or CPU-limit errors were recorded.

The unchanged-content code redeployment and pending-publication controls passed in `.context/cloudflare-publication-gate-proof.json`. Setup credentials were subsequently replaced and retired; real GitHub login passed again, old sessions were denied, and a new build using the replacement content token and deploy hook reached its matching live marker. The final public and draft documents still match the original gallery content exactly, with all 13 history records retained. Evidence: `.context/cloudflare-post-rotation-proof.json`.

## Cloudflare handoff and launch checks

The public preview and `/admin` editor run in the developer’s Cloudflare account. The private content repository, OAuth, scoped content credentials, and Workers Builds integration are connected and verified, including repeated owner sign-in and publication after credential replacement. The production domain and newsletter configuration are unchanged; no Workers paid plan was activated. Preview success does not establish a zero-cost production budget. See the current deployment section in the Cloudflare guide.

1. Obtain the client’s GitHub identity and explicitly configure owner access; the developer’s current login is not client access. When moving to the client’s separate Cloudflare account, redeploy there, preserve the private content history, recreate bindings/build integration/secrets, and update the login origin and OAuth callback together. Follow the Cloudflare guide and verify the new hostname before domain cutover.
2. Persistence after an unchanged-content code redeployment, pending-publication controls, credential rotation, repeated owner sign-in, and the final publication all passed. Evidence is `.context/cloudflare-publication-gate-proof.json` and `.context/cloudflare-post-rotation-proof.json`. Repeat the full workflow after account migration. Keep the existing host available until the client’s final configuration passes.
3. Review imported legal text before cutover. The imported legal notice still identifies Squarespace as host and includes historical domain references. Update hosting, privacy, and contact details to the actual arrangement with the owner’s approval. These pages were preserved as content, not certified as current legal advice.
4. Confirm the inquiry inbox. `src/data/contact.js` still uses the user-supplied temporary `martin.basdevant@icloud.com`. Inquiry composition uses the visitor’s email app; no direct sending service has been added.
5. Resolve newsletter signup. The current homepage link points to `https://cutoffgallery.art/#block-yui_3_17_2_1_1749551713236_1546`, a Squarespace block absent from the new site. After domain cutover it would no longer open signup. Retain the client’s actual signup provider or choose a replacement destination and verify submission before launch; the existing link was deliberately left unchanged pending that choice.
6. Configure and verify both production language domains, certificates, canonical URLs, reciprocal alternates, sitemaps, redirects, and real 404 responses. Do not remove Weglot or cancel its subscription until the approved English content and domain transition are verified.
7. Confirm the owner’s public-image policy and check consent/cookie behavior against services actually enabled. Analytics, conversion tracking, newsletter handling, and the current site’s cookie implementation have not been connected or audited by this migration.
8. Use the client’s Search Console access after cutover to inspect representative French/English pages, submit/check both sitemaps, and monitor indexation and performance. Preserve the existing property and do not treat implementation completion as measured SEO improvement.

No additional editorial landing pages, backlink outreach, keyword-volume research, or automated acquisition messaging were added. Those remain separate work after the existing site and owner workflow are hosted and verified.
