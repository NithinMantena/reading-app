# Deployment guide

The app is a static site on Cloudflare Pages backed by a Supabase project. Nothing here is
provisioned automatically; these are the one-time steps. Budget about 30 minutes.

## 1. Create the Supabase project

1. Sign in at https://supabase.com/dashboard and create a project (any region; the free plan works
   for Phase 1). Save the **database password** you choose.
2. From *Project Settings → API* copy:
   - Project URL (`https://<ref>.supabase.co`)
   - `anon` public key
   - Project reference id (`<ref>`)
3. Check the plan's backup capability before relying on it (*Project Settings → Database → Backups*).
   Free plans have no point-in-time recovery; schedule the JSON export from Preferences instead.

## 2. Create the GitHub OAuth app

1. GitHub → *Settings → Developer settings → OAuth Apps → New OAuth App*.
   - Homepage URL: `https://nithins-nightstand.pages.dev/`
   - Authorization callback URL: `https://<ref>.supabase.co/auth/v1/callback`
2. Copy the client id and generate a client secret.
3. Supabase → *Authentication → Providers → GitHub*: enable, paste client id and secret.
4. Supabase → *Authentication → URL Configuration*:
   - Site URL: `https://nithins-nightstand.pages.dev/`
   - Additional redirect URLs: `https://nithins-nightstand.pages.dev/**` and `http://localhost:5173/**`

Only the GitHub account whose login matches `app_owner.github_login` (seeded as `NithinMantena`)
can read or write data. Anyone else can sign in and will be told the app is private.

## 3. Apply the schema and deploy the API

Option A — GitHub Actions (no local CLI needed):

1. Repository → *Settings → Secrets and variables → Actions*.
   - Secrets: `SUPABASE_ACCESS_TOKEN` (from https://supabase.com/dashboard/account/tokens),
     `SUPABASE_PROJECT_REF`, `SUPABASE_DB_PASSWORD`.
   - Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`.
2. Run the **Deploy backend (Supabase)** workflow from the Actions tab. It pushes
   `supabase/migrations` and deploys the `api` function with JWT verification disabled
   (the function verifies sessions and integration tokens itself).

Option B — local CLI:

```bash
npx supabase login
npx supabase link --project-ref <ref>
npx supabase db push
npx supabase functions deploy api --no-verify-jwt
```

Then set the function's optional configuration (either way):

```bash
npx supabase secrets set APP_URL=https://nithins-nightstand.pages.dev OWNER_GITHUB_LOGIN=NithinMantena
```

`SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY` are injected by Supabase
automatically. Never put the service role key anywhere in this repository.

## 4. Hosting: Cloudflare Pages

The site is the Cloudflare Pages project `nithins-nightstand`, at `https://nithins-nightstand.pages.dev/`.
It publishes the `cloudflare-site` branch as it is, with no build command. Never edit that branch by
hand.

The **Build and deploy site** workflow runs on every push to `main` and once a day. It runs the
tests, builds with the two `VITE_*` variables, refuses to publish if anything secret-looking appears
in the bundle, and replaces the `cloudflare-site` branch with the result.

The site lived at `https://nithinmantena.github.io/reading-app/` until December 2026. GitHub Pages
(*Settings → Pages → Source: GitHub Actions*) stays on so that `github-pages/forward.html` can send
old links to the same page at the new address.

### A private preview before going live

Push the draft to the `draft` branch. **Build private preview** tests and builds it and replaces the
`preview` branch, which appears at `https://preview.nithins-nightstand.pages.dev` behind a sign-in
(a Cloudflare Access app on `*.nithins-nightstand.pages.dev`; keep it for as long as previews are on).
The preview shows the live library but can't change it: the desk is closed there and questions on the
Ask page are not sent. When it is approved, merge the same commit to `main`. Never edit `preview` by hand.

### Pages, addresses and headers

`scripts/postbuild.mjs` writes one HTML file per page, so each book, review and note has its own
title, description and cover when shared, and draws its menu before the app code arrives. It also
writes `sitemap.xml`. `public/_redirects` serves the desk's addresses from `app.html`; anything else
unknown gets `404.html`. A book added since the last build still opens, with a 404 status until the
daily rebuild. `public/_headers` sets the response headers and how long files are cached. To try the
page files without a backend, build with `NN_SITE_JSON=<a saved public payload>`.

### Book covers on the site

Open Library is slow to serve covers (often a second or more each, through redirects to a
different archive.org host per image). So the site build copies every Open Library cover in the
live public payload, in all three sizes, into `dist/covers/` (`scripts/coverMirror.ts`), and the
site loads those copies from its own host. A book added after the last deploy loads its cover from
Open Library until the next deploy. The copy step runs in CI (or with `NN_COVER_MIRROR=1`), takes
about 15 to 60 seconds, never fails the build, and is skipped with `NN_COVER_MIRROR=0`.

## 5. First sign-in

Open the site, sign in with GitHub, confirm the time zone, add interests. Then in
*Preferences → OpenClaw integration* create a token and configure the bot (see `docs/OPENCLAW.md`).

## Local development

```bash
cp .env.example .env      # fill in VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
npm install
npm run dev               # http://localhost:5173
npm test                  # period and URL unit tests
```

Local Edge Function development needs Docker and `npx supabase start`; the hosted function is
usually simpler for a single-user app.

## Enabling generation (Phase 2)

1. Model keys: paste them in the app under Preferences → AI models (Google or Claude for the
   main model, plus TypeSafe for Jev). They are stored in Supabase Vault. Repository secrets
   `ANTHROPIC_API_KEY`, `GEMINI_API_KEY` and `TYPESAFE_API_KEY` also work as a fallback, set
   from a terminal with the GitHub CLI, which prompts for the value so it never lands in shell
   history:

   ```bash
   gh secret set GEMINI_API_KEY --repo NithinMantena/reading-app
   ```

   Search and other optional repository secrets:
   - `EXA_API_KEY` (recommended for daily/weekly quality) from https://dashboard.exa.ai
   - `BRAVE_API_KEY` (optional alternative), `OPENALEX_MAILTO` (optional, your email for polite-pool access)
2. Run the **Deploy backend (Supabase)** workflow (Actions tab → *Deploy backend (Supabase)* →
   *Run workflow*, or `gh workflow run supabase.yml`). It forwards whichever of those secrets are
   present to the functions and deploys both `api` and `worker`. The migration also enables
   `pg_cron` and `pg_net` and schedules the dispatcher and worker ticks. Adding a secret alone
   does nothing until this workflow runs.

   Alternative without GitHub: `npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-...` after
   `npx supabase link`. Functions pick up new secrets on their next invocation.
3. In the app, Preferences → Generation budget: set a monthly cap above 0 and check the
   Services and rates table shows the provider and the two cron jobs.
4. Discover → Generate first editions. Progress shows per shelf; details in Preferences → Generation runs.

Details, costs, and operating notes: `docs/GENERATION.md`.

## Seeding from the spreadsheet export

`npm run seed -- <seed.md> <out.json> [<unresolved.md>]` converts the "Application Seed Data"
markdown into the import format. Keep the output outside the public repository (it is reading
history). Import it in Preferences → Your data → Import JSON (preview first), or with the bot:
`node bot/reading.mjs import <out.json>` to preview and `--commit` to apply.
