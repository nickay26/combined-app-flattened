# Combined App: Metro System + School Forms

One Node.js process, one port, serving:

- **Metro System** — at `/` (live updates, Excel-template mapping/PDF export, AI form reading — see `METRO-NOTES.md`)
- **School Forms** — at `/school/` (a tab bar across 10 pages: the original 6 certificate forms, plus the
  Notary Translation System — NRC, Household Register, Business License, Tax Receipt)

A nav bar at the top of both sections switches between them. `pages/metro-theme.css` gives both
sections a shared visual theme; `pages/sync-fields.js` and `pages/sync-student.js` keep applicant/
guarantor data and the selected Metro student in sync across the School Forms pages (same-origin,
via `localStorage`).

## Run it

```bash
npm install
npm start
```
Then open http://localhost:4000/

## Configuration (.env)

Copy `.env.example` to `.env` and fill in `GEMINI_API_KEY` and `MYSQL_URL` (same shared database
for both halves — see comments in `.env.example`). Metro falls back to its own SQLite database if
`MYSQL_URL` is left unset; School Forms always needs MySQL.

Run `school_records_json_table.sql` once against your `kk_school_form` database — this creates the
one JSON-based table (`school_records`) that all 6 data-saving forms now write to (Business License
and Tax Receipt still don't save anything — they just generate a `.docx` on the spot).

If you already have data in the old 8 typed tables (`supporter_documents`, `myanmar_supporter_forms`,
`tax_certificates`, `learning_period_certificates`, `nrc_records`, `nrc_translations`,
`household_records`, `household_members`) from earlier testing, run:
```bash
node scripts/migrate-school-records-to-json.js
```
This copies everything from those tables into `school_records` as JSON. It's read-only on the old
tables — nothing there gets deleted or changed, and running it twice won't duplicate rows.

## About this rebuild

Two files were missing from the zip you sent — **`server.js`** and **`package.json`** — so I
reconstructed both. `package.json`'s dependencies were derived by scanning every `import`/`require`
across the whole project; `server.js` follows the exact wiring your `Dockerfile` already describes
(`COPY server.js metro-app.js school-routes.js`) and the same `createApp()`/`requestListener`
contract `metro-app.js` already exposes. Worth double-checking against your own originals if you
still have them, in case something built around a feature I don't know about.

I also noticed `data/metro.db` and `data/backups/` were included in the zip (despite `.gitignore`
excluding them) — they came through untouched, so your existing Metro data should load as-is, but
worth a quick check after you first boot this.

## Known gap (from the original Notary project, not something I added)

The NRC Translation page's "Export" button calls `/api/export/nrc/:id`, which doesn't have a
backend implementation. It'll 404 if clicked — let me know if you want it built.

## Project layout

```
server.js            entry point / unified router (reconstructed)
package.json          (reconstructed)
metro-app.js          Metro System: web server, REST API, live updates, Excel/PDF, AI form reading
school-routes.js       School Forms + Notary API (Express), mounted at /school/api
lib/                   Metro's store (SQLite/MySQL), auth, AI, Excel (xlsx) handling
public/                Metro's page (index.html, script.js, app-ui.js, style.css)
pages/                 School Forms' 10 pages + shared theme/sync files
  metro-theme.css        shared visual theme
  sync-fields.js         cross-page field sync (applicant/guarantor)
  sync-student.js        fills applicant name from Metro's selected student
  css/, js/, templates/  Notary system's assets and .docx templates
migrations/            SQL migrations for Metro's own schema
scripts/migrate.js      copies Metro's SQLite data into MySQL
test/                  automated tests (npm test)
data/                  SQLite only: metro.db + daily backups
```
