# Email login for the gallery editor

The editor supports Cloudflare Access one-time email codes. The client needs an authorized email address and access to its inbox; no GitHub or Cloudflare account is needed. GitHub still stores gallery content privately and builds still use the existing repository token.

## Activation status

On 8 December 2026, commit `6baca48` deployed successfully through Workers Builds. Zero Trust Free was activated after account-owner approval of its terms and billing authorization. An exact-email policy preserves the existing developer owner's access. The client email address remains to be supplied before adding the client.

The live editor now redirects to the email-code screen. A real code sign-in reached the authenticated editor without GitHub, and an edit saved through that session was independently read back from private content storage. The original title was then restored. The client's email still needs authorization before they can sign in.

The application has an eight-hour session, One-time PIN as its sole identity provider, an HttpOnly cookie with SameSite=Lax, and four destinations limited to `/admin`, `/admin/*`, `/api`, and `/api/*`. The application ID is `94bc6620-a22d-4055-9c5d-ffb1566b5f31`, its policy ID is `19c8292d-b8a9-4f3e-af06-666a4daccf67`, and its team hostname is `frosty-hill-91fa.cloudflareaccess.com`. Email addresses and runtime settings are stored privately, not in this repository.

Verification: 91 unit/regression tests passed (two optional suites skipped at that run), 20 checks in the complete GitHub/Access workerd integration suites passed, and seven local browser checks passed including retention and successful resaving of unsaved text after session expiry and a single visible editor logo on desktop/mobile. Thirteen anonymous hosted-route checks passed; public content remains identical to the prior publication, `mx3no007-f6827ffe96`. The complete private draft was restored exactly after the sign-in/save proof, and all 13 existing publication records remain. Evidence is in `.context/email-login-browser-proof.json` and `.context/email-access-hosted-proof.json`. Local authentication was simulated; the real hosted email-code exchange and authenticated private save were verified separately in the browser.

## Cloudflare configuration

1. Activate Zero Trust Free in the existing gallery hosting account after the account owner approves its checkout terms and billing authorization.
2. Set up an Access team domain. Explicitly add **One-time PIN** as an identity provider; do not assume it is enabled by default.
3. Create one **self-hosted, hostname-based** Access application named `Cut Off Gallery — Éditeur`. Protect these four destinations on the gallery editor hostname:
   - `/admin`
   - `/admin/*`
   - `/api`
   - `/api/*`
4. Select only One-time PIN as the login method. Use an **Allow** policy listing the exact authorized email addresses. Do not use an entire email domain or Everyone. Set the application session duration to eight hours.
5. Leave the root homepage, artwork routes, public images, `/content/published.json`, `/content-version.json`, and museum routes outside Access. Do not enable protection for the entire Worker or all Workers.
6. Record the application's audience tag and team hostname. Install these runtime settings together:

| Setting | Value |
| --- | --- |
| `GALLERY_AUTH_PROVIDER` | `cloudflare-access` |
| `GALLERY_ACCESS_TEAM_DOMAIN` | Bare team hostname, e.g. `gallery-team.cloudflareaccess.com` |
| `GALLERY_ACCESS_AUD` | Exact Access application audience tag |
| `GALLERY_OWNER_EMAILS` | Comma-separated list of the exact approved email addresses |
| `GALLERY_SITE_ORIGIN` | Exact HTTPS origin used for the editor |

Keep owner email addresses out of the public repository; runtime secret bindings can hold these settings. Keep the existing private-content token and deploy hook. These settings are not build-time variables and must never be prefixed with `VITE_`.

7. Deploy the tested code and verify both the Access policy and Worker allowlist. A person must pass both checks. Changing either allowlist can remove access; adding a new owner requires updating both.
8. Verify the workflow below before retiring the former GitHub OAuth settings. GitHub OAuth is ignored when `cloudflare-access` is explicitly selected, and an incomplete or unknown provider configuration fails closed.

## Security and session behavior

Cloudflare sends and verifies the email codes and owns the session cookie. The Worker independently verifies the JWT signature, issuer, audience, expiry, token type, and exact owner email on every private API request. A plain email header, an old Auth.js cookie, or a token for another Access application grants no editor access. The Worker does not issue a second session that outlives Access.

Both admin and API paths must pass through Access. Validating a signed cookie only inside an unprotected API would not detect a revoked token until it expired. Cloudflare's edge provides that revocation check. Do not rely on `ctx.access`: Workers with Static Assets currently run behind a router that does not forward that context.

API requests use `X-Requested-With: XMLHttpRequest` so an expired Access session returns an authentication error instead of redirecting a background fetch to another origin. If access expires during editing, the editor retains unsaved changes in the current tab and offers **Se reconnecter** in a new tab. After signing in there, return to the original tab and save again. Closing or reloading the original tab can still discard unsaved work.

Sign-out uses Cloudflare's logout endpoint and returns to the public gallery. There is no local password to remember, share, or reset.

## Acceptance checks

- Public homepage, artwork pages, museum, and public content marker remain accessible without signing in.
- `/admin`, `/admin/login`, and private API paths require Access authentication.
- An allowed email receives a real code, signs in, and opens the editor with no GitHub authorization prompt.
- Anonymous visitors, unlisted emails, altered or expired JWTs, wrong-audience tokens, and former GitHub sessions cannot read drafts, original uploads, or history.
- Foreign-origin writes and writes without the editor header remain denied.
- A saved draft persists in a fresh session. An expired session preserves unsaved text and allows saving after reconnection.
- Private desktop/mobile previews, publication, deployment-state checks, and History restoration still work.
- Publication preserves unrelated pages and the independent museum ordering. The live content marker matches the requested publication after the build completes.
- Sign-out removes access; reopening the editor requires authentication again. Verify Access policy revocation as well as Worker allowlist removal.

Existing publication timings remain build-dependent. Previous hosted trials took approximately 76–115 seconds from request to first observed live marker; saving a draft does not trigger publication.

The editor's production CSS no longer imports Puck's optional font stylesheet from its CDN. That request could delay or prevent the entire editor from mounting before authentication was checked. A Vite transform removes only that import, retaining Puck's component styles and the gallery's existing font stack. The actual CSS pipeline regression and a compiled-browser check with external requests blocked both pass; the latter opens the editor with one visible logo and no JavaScript errors.

## Account and domain handover

When moving to the client's Cloudflare account or changing the editor hostname, recreate the Access application and exact-path policy, update the team/audience/origin settings, and repeat the real login and publication checks. Do not transfer the developer's entire Cloudflare account or its unrelated services.

References: [Access for Workers](https://developers.cloudflare.com/workers/configuration/cloudflare-access/), [one-time PIN login](https://developers.cloudflare.com/cloudflare-one/integrations/identity-providers/one-time-pin/), [application paths](https://developers.cloudflare.com/cloudflare-one/access-controls/policies/app-paths/), and [session management](https://developers.cloudflare.com/cloudflare-one/access-controls/access-settings/session-management/).
