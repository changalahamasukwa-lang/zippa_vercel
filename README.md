# Zippa on Vercel

The same delivery site, built to run on Vercel. Static pages are in `public/`, the API is `server.js` (started through `src/index.js`), and all data lives in a Postgres database.

## Deploy
1. Put these files in their own GitHub repository (`package.json`, `server.js`, `src` and `public` at the top level).
2. On vercel.com choose Add New > Project and import the repository.
3. Under Environment Variables add `DATABASE_URL` (a Neon connection string, use a NEW Neon project, not the one the Render site uses) and `ADMIN_CODE` (a secret you make up). Optionally add `SESSION_SECRET`.
4. Deploy. Open the `.vercel.app` address, go to `/login.html`, create an Administrator account with your `ADMIN_CODE`.

## Run locally
`npm install`, then `npm start` (uses local files unless `DATABASE_URL` is set).

## Notes
- Sign-in uses a signed cookie, so it works across servers. Changing a password signs that account out everywhere.
- Each request reloads the data first. If two requests change data at the same instant, the later save wins.
- Customers, couriers, administrators, codes, resets and suspensions work as in the Render version.
- Do not point this and the Render version at the same database. The Render version keeps its own copy in memory and can overwrite changes.
