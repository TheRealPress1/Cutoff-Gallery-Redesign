# Cut Off Gallery

A photography collection and interactive gallery built with React, Vite, and Three.js.

For the built-in owner editor, see [setup, publication, and recovery](docs/editor-setup.md). The current [SEO and content migration guide](docs/seo-migration.md) documents the eight-work catalogue, bilingual editorial controls, preserved URLs, verification, and launch checks; it supersedes the older six-work editing scope in the setup guide. The Cloudflare deployment has its own [setup and verification guide](docs/cloudflare-setup.md). Hosted GitHub owner sign-in, draft-to-live publication, and History restoration have passed; remaining handover checks are recorded in those guides.

## Run

```sh
npm install
npm run dev
```

Open the printed preview address. If `localhost` resolves to another local server, use `http://127.0.0.1:5173`.

```sh
npm test
npm run build
npm run preview
```

The public site is built into static files in `dist/`, including French and English page HTML, metadata, sitemaps, and full interview text. The owner editor can use Vercel functions or a Cloudflare Worker for authentication and private Git content operations. An unconfigured build uses the imported version 2 catalogue and keeps owner editing disabled. Cloudflare has separate build/deploy commands and output in `dist-cloudflare/`; run `npm run build:cloudflare`, then `npm run dev:cloudflare` for a public-site runtime preview on port 5188. The full local editor demo remains on port 5187.

## Client preview deployment

Current Cloudflare preview: https://cutoff-gallery.therealpress1.workers.dev

Owner editor: https://cutoff-gallery.therealpress1.workers.dev/admin

The site is deployed in the developer’s Cloudflare account and marked `noindex`. French/English pages and the desktop/mobile museum have passed hosted checks. GitHub sign-in, private content storage, and Workers Builds are connected. The hosted proof verified bilingual edits, image replacement, crop/layout changes, private desktop/mobile preview, fresh-session persistence, a matching live publication, and restoration of the original content, images, and layout. Unchanged-content redeployment and the hosted publication safeguards also passed. Setup credentials have been replaced and retired; repeated GitHub sign-in and a final publication using the replacement credentials passed. The original gallery content remains live, with its publication history preserved.

Editor access currently belongs to the developer’s GitHub account, `TheRealPress1`; the client’s GitHub identity is still required for client access. The current production domain remains unchanged. No Workers paid plan was activated, and this preview is not a guarantee of free production operation. See [current deployment and handover](docs/cloudflare-setup.md#current-preview-and-handover).

Previous Vercel preview: https://cutoff-gallery-redesign.vercel.app. It has not received these editor/SEO changes.

Vercel project: https://vercel.com/timetospammyline-7173s-projects/cutoff-gallery-redesign

The workspace is linked to this project through the gitignored `.vercel/` directory. The first deployment was published directly from this workspace; Git-based automatic deployments have not been configured. To publish the latest local changes at the same address:

```sh
vercel deploy --prod --scope timetospammyline-7173s-projects
```

`vercel.json` sets the Vite build, `dist` output and editor API routes. `.vercelignore` excludes local context, credentials, attachments and generated files from uploads. The original public catalogue preview needs no environment variables. Owner editing has not been configured on this older Vercel deployment; use the Cloudflare editor above.

## Experience

- The landing page at `/` reproduces the original gallery’s white header, serif navigation, full-width slideshow, scrolling edition line, photography grid, introduction, and footer. The 3D museum is a separate page at `/gallery`, accessible from “Galerie” in the header. Slideshow controls support touch swipes, arrow keys, pause, and reduced motion. Legal pages are available locally. Newsletter signup still links to the original Squarespace block and needs a working destination before domain cutover; no new subscription backend is configured.

- French is the main-site language; the English host serves English pages, with `?lang=en` available for local preview. The header’s globe/language dropdown switches French and English; dialog flag controls use a brief spinning globe animation, updating interface text, artwork descriptions, photographer biographies, print controls, accessibility labels, and inquiry templates. Separate inquiry messages and subjects preserve edits in each language.
- A 3D museum room sized to its selected works, currently eight framed photographs, with individual spotlights and smooth camera navigation. Dark mode retains the original stone floor and subtle radial seams. Light mode has natural oak floorboards, fine wood grain, and staggered joints. The moon/sun control animates between dark and warm cream surroundings with a soft chalk ceiling, while preserving the photographs’ lighting, colors, and camera position. Light mode is the default for a first visit. The preference key is versioned so older automatically saved dark defaults reset once; new choices persist. The selected theme follows every screen: the collection, photographer profiles, print studio, About, and inquiry composer. It is remembered on refresh when browser storage is available. Theme and language controls sit on the right of each header or dialog; the expand/restore button brings the main navigation bar back when leaving immersive view.
- Click a photograph or its museum label to approach it in the room. Its physical frame stays in 3D on the left, with the story, photographer, edition, paper, and dimensions alongside it. On phones, the wall label sits below the work.
- Click a detail in the focused photograph to magnify it 2.5× inside the same frame. A magnifying-glass button appears at the photograph’s top-right on hover or keyboard focus, and stays visible on touchscreens. Drag to inspect the original image; the frame, wall, camera, and information panel stay fixed. The zoom-out icon, Escape, Down arrow, or a zoom-out gesture restores the whole photograph. Zoom and pan stay inside the image boundaries, with smooth reversible transitions and reduced-motion support.
- “Explore the print” opens a separate studio view with front, left, and right frame perspectives. The angled frame is a visualization, not additional product photography.
- Choose “A closer look” in the studio view, then drag the enlarged photograph to inspect its details. The focused image also supports arrow-key panning. Closing the studio returns to the same place in the room.
- On desktop, drag horizontally to turn freely through 360° around the room. Click any visible photograph from any angle to approach it. The wall label and navigation follow the work you are looking toward; arrows move to the adjacent photograph.
- The keyboard’s left/right arrows move between photographs; up approaches the currently viewed work, then magnifies its details. Down steps back through the same views to the room. These gallery shortcuts leave open dialogs and editable fields alone.
- On touchscreens, swipe left for the next photograph or right for the previous one. Each completed horizontal swipe snaps to one adjacent work, including while inspecting the full framed photograph; the camera stays still under your finger. After tapping to magnify, one-finger drags pan inside the photo instead. Vertical scrolling in the information panel remains native.
- Phone rendering uses native screen resolution up to 3×, bounded to four million drawing pixels. The source photographs stay unchanged; higher rendering resolution adds no image download weight.
- Pinch or scroll down over a photograph to approach it, then magnify a detail. Pinching out or scrolling up restores the whole photo first, then returns to the room. Each gesture advances one level. The artwork information panel keeps its normal scrolling.
- Two-finger horizontal trackpad scrolling moves to the previous or next photograph, using the same transition as the keyboard arrows. Each gesture advances once, including its momentum, and keeps the focused view open when inspecting a work.
- All seven photographers have dedicated profiles: Willy Vainqueur, Denis Rouvre, Cyril Villemain, David Dahan, Romain Bourven, Marco Dos Santos, and Foc Kan. `/photographes` lists them; `/photographes/<slug>` opens a profile, with sourced French/English biographies and linked gallery works. Existing portraits are retained; profiles without a supplied portrait use initials. Browser Back and the page’s back action restore the previous viewing context.
- “Step closer” and immersive view. The expand/restore button sits first in the artwork navigation controls, including on phones.
- Accessible collection grid, responsive artwork dialogs, and reduced motion support.
- About is a full editorial page at `/about`, with the gallery’s original story and a contact action. It shares the main navigation, animated underline, language, and theme controls. Main-page routes support direct links, refresh, and browser Back/Forward; the collection is at `/collection`. Artwork pages retain their existing `/collection/<slug>` URLs. Legacy fragment links remain compatible, and known historical Justice and DJ Mehdi URLs redirect to their current pages.
- A full-screen inquiry composer with editable message, subject, signature, and a clipped photograph of the selected work. It opens a prefilled draft in the visitor’s email app; the visitor reviews and sends it there. A copy action provides a fallback. No messages are sent automatically.
- WebGL fallback and rendering only when the scene changes.

## Content

The original Cut Off Gallery wordmark is sourced from the existing gallery site's header, stored in `public/brand/cutoff-gallery.png`, and adapts to white or dark headers. The original site uses Orpheus Pro; the restored header and homepage use Cormorant Garamond as a close open-font substitute, with Georgia as the local fallback. The Justice slideshow image is copied from the original homepage into `public/home/`; the other slides reuse the collection assets.

The current seed is built by `src/content/seed.js` from `src/data/catalogue-import.json`, retaining existing selected photographs and presentation settings from the legacy data modules. It contains eight artworks, seven photographers, six complete bilingual interviews, and seven site pages. `scripts/import-gallery-content.py` reproduces the import from the saved source audit; `src/data/catalogue-import-sources.json` records source URLs, source HTML hashes, and interview inventories. That provenance file is not imported into the browser bundle. A configured publication uses the private content repository’s published snapshot instead of resetting to this seed. Assets are hosted locally in `public/artworks/`; photography remains the property of its respective rights holders.

Current bilingual biographies are imported from the live gallery and editable in the owner’s **Textes** panel. Legacy portrait choices, credits, and crops are retained from `src/data/photographers.js`. Willy Vainqueur’s portrait is credited to him in the linked Red Bulletin interview. Denis Rouvre’s portrait comes from his World Press Photo profile; its creator is not identified, so the caption names the source without assigning copyright. Cyril Villemain, David Dahan, and Romain Bourven’s portraits were supplied by the user; no unverified photographer credits are assigned. David’s selected cover image was subsequently replaced with the identical 1440 × 1440 version published on [Apple Music](https://music.apple.com/us/song/775146417), replacing the 480 × 480 upload. His imported biography now describes his work as a photographer and photographic printer. Portrait assets are in `public/photographers/`.

Edition sizes now follow the source catalogue: both Daft Punk works and DJ Mehdi have 25 prints, Kendrick Lamar and David Guetta 10, Dee Nasty 15, Phoenix 12, and Justice 23. Each source lists two artist proofs. Kendrick’s year is 2014 and Justice’s is 2006. Print specifications, artist proofs, dates, and metadata come from published source content; the unconfirmed Daft Punk SEO proposal was not substituted for approved copy. Existing private version 1 history keeps its original content and can be explicitly upgraded when restored; see the migration guide.

Pricing and remaining stock are deliberately not invented. Availability, shipping, and acquisition are handled by the existing gallery contact channel.

The temporary inquiry inbox, supplied by the user, is configured in `src/data/contact.js`. The email draft includes the selected work’s title, photographer, year, and original gallery link. The on-screen photograph is visual context; `mailto:` cannot attach an image automatically. No email service, backend, or API key is required for this flow.
