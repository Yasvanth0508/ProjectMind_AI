# ProjectMind AI frontend

Use Node 22. Run `npm ci`, set `VITE_API_BASE_URL` to your FastAPI origin (default http://127.0.0.1:8000), then `npm run dev` on port 3000. Restart Vite after changing environment settings. Never put service credentials in the browser. The backend must allow the frontend origin through CORS.

Run `npm run build` before `npm test` or `npm start`. The test runs against the built app using installed Edge (set BROWSER_CHANNEL=chrome for Chrome) with API requests intercepted. Start previews the static build; it does not launch an API. Rebuild after changing the API URL.

Documents loads the private project library on demand. Apply both migrations in order before deploying. Index-only records have no original PDF for preview or download.

## Authentication setup

Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY to the same Supabase project as FastAPI. Use a publishable or legacy anon key, never a service-role key. For local testing set VITE_API_BASE_URL=http://127.0.0.1:8000 and restart Vite. Hosted API deployments must include the authenticated /me endpoint.

Enable email/password sign-in and email confirmation in Supabase. Allow http://localhost:3000/confirm and http://localhost:3000/reset-password in Auth redirect URLs. Include the equivalent HTTPS URLs for production. Serve the SPA on both paths. Open links in the requesting browser for PKCE. Check signup, confirmation, logout, password recovery and sign-in against staging before release.

Verify two-account isolation and private PDF storage on staging before onboarding users.
