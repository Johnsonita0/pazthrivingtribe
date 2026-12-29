# PAZ Personal Planner setup

The planner is available at `/planner` and can be installed from a supported mobile browser. Supabase is used only for account sign-in and session verification. Planner answers are stored as private JSON objects in Cloudflare R2, not in Supabase or browser storage.

## Supabase

1. In **Google Cloud Console**, add `https://pcprbkqpxntxgtseiyie.supabase.co/auth/v1/callback` as an authorized redirect URI for the OAuth client. In **Supabase → Authentication → Providers**, enable Google and enter that client's ID and secret.
2. In **Supabase → Authentication → URL Configuration**, set the site URL to your deployed planner origin and add the full planner return URLs to the allowed redirect URLs: `https://paz-personal-planner.onrender.com/planner/` and, for local development, `http://localhost:5173/planner/`. Add your custom-domain planner URL too if you use one.
3. If email confirmation is enabled, users must confirm their email before signing in.

If Supabase returns `Unsupported provider: provider is not enabled`, Google is not enabled/configured in **Authentication → Providers**. This must be fixed in the Supabase project dashboard; frontend code cannot enable an OAuth provider without the Google OAuth client credentials.

The browser visiting the Supabase `/auth/v1/authorize` URL is the expected OAuth handoff. Browser auth uses PKCE so the access token is not carried in the OAuth redirect URL. The project URL and browser anon key are public identifiers; never expose the Supabase service-role key, Google client secret, or R2 credentials in frontend code. A custom Supabase auth domain can change the visible hostname, but it does not replace provider configuration or add authorization by itself.

## Planner data storage

The planner does not use a Supabase SQL table. As requested, Supabase handles authentication/session verification while each annual planner is stored as a private JSON object in R2 at `personal-planners/<verified-user-id>/<year>.json`. R2 is object storage, so this uses authenticated object reads/writes rather than SQL. No SQL migration is required unless you decide to move planner content to Supabase Postgres.

## Render

The frontend and API are separate Git repositories in this workspace, so the workspace-level `render.yaml` is not included when either repository is pushed. Create or configure two Render services:

- **Static site:** connect the frontend repository, build with `npm install && npm run build`, and publish `dist`. Set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_PLANNER_API_URL` to the API service's public origin.
- **API web service:** connect the backend repository, build with `npm install`, and start with `npm start`. Set `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, and `R2_BUCKET_NAME`.
- Set `CORS_ALLOWED_ORIGINS` on the API service to the static site's exact origin. Include any custom domain used for the planner.

If you instead combine both repositories under one repository root, the workspace-level Blueprint can define both services using their `frontend` and `backend` root directories.

The Supabase anon key is intended for browser use. Never put the service-role key or R2 credentials in the static site's environment or frontend code. The API validates the Supabase access token, derives the R2 object key from that verified user ID, and reads or writes only that user's private planner object.

The local `npm run dev` command starts both the Vite app and API server. Local API development loads R2 and server-only Supabase credentials from `backend/.env.local` (or `backend/.env`); keep those files private and out of source control.

The static-site rewrite serves the single-page app for `/planner` and its trailing-slash version. The planner manifest starts the installed app at `/planner/`; its service worker and install prompt are scoped to the planner path.

## Install

On Android, use the browser's **Install app** prompt or **Add to Home screen** action. On iPhone or iPad, use **Share → Add to Home Screen**. The app shell can load offline after its first successful visit, but planner answers require a network connection and are saved only in R2.
