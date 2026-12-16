# Metro IT · Applicant System (Node.js + SQLite or MySQL, live updates)

> This file is Metro-specific reference only. Metro's code now lives directly in the project
> root alongside School Forms' (`metro-app.js`, `lib/`, `public/`, `scripts/`, `test/`, `data/` —
> no separate `metro/` folder), sharing one `package.json`/`Dockerfile`. See the top-level
> `README.md` for the full layout and how to run everything. What's below documents how
> Metro itself behaves, for reference.

Staff enter applicant data once; the school's forms (様式 a–h), papers made from uploaded forms and
translations of ID cards are produced from it. Everything is stored in a real database (**SQLite by default, or
MySQL/MariaDB**) and **every change appears on everyone's screen at once** (live updates, no refresh).

```
metro-app.js       web server, REST API, live updates (Server-Sent Events), presence
lib/store.js       chooses the database (SQLite or MySQL)
lib/store-sqlite.js SQLite store, daily backups
lib/store-mysql.js  MySQL / MariaDB store
scripts/migrate.js  copies an existing SQLite database into MySQL
lib/auth.js        optional password sign-in
lib/ai.js          reads uploaded forms and documents (Claude, OpenAI-compatible or Gemini)
public/index.html   the page: your 9 tabs, Tailwind (CDN), template banner, student bar
public/style.css    your stylesheet plus the Excel mapping grid
public/script.js    one script: form data, students, live updates, Excel templates, mapping screen
public/app-ui.js    layers intake/i18n/repeaters/gap-section/cross-app-student-bridge on top of script.js
test/              automatic tests  (run from the project root: npm test)
data/              SQLite only: created on first start (metro.db and backups/)
```

Everything below (settings, live updates, MySQL, Docker, Excel forms) still applies exactly as written —
only *where* you run the install/start/Docker commands from has changed (the project root, not here).

## Settings (environment variables, all optional)

| Name | Meaning |
|---|---|
| `PORT` | default `3000` |
| `DATA_DIR` | SQLite only: where the database and backups live, default `./data` (must be on a disk that is kept) |
| `MYSQL_URL` | use MySQL: `mysql://user:password@host:3306/database`. Or give `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE` |
| `DB_TYPE` | optional: `sqlite` or `mysql` to force one (otherwise MySQL is used when `MYSQL_URL` or `MYSQL_HOST` is set) |
| `MYSQL_POOL` | optional: number of database connections, default 10 |
| `STAFF_PASSWORD` | turns **sign-in on**. Without it the app is open: anyone who can reach the address can read and change student data |
| `SOFFICE_BIN`, `PDF_TIMEOUT_MS` | LibreOffice program for PDFs (default `soffice`) and its time limit (default 90000 ms) |
| `ADMIN_PASSWORD` | a second password; with sign-in on, only this role can delete students |
| `SESSION_SECRET` | 16+ random characters so sign-ins survive a restart (otherwise everyone signs in again after a restart) |
| `AI_PROVIDER` | `anthropic` (default), `openai` or `gemini` |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Claude (model default `claude-sonnet-5-5`) |
| `OPENAI_API_KEY`, `OPENAI_MODEL`, `OPENAI_BASE_URL` | OpenAI or any OpenAI-compatible service; no default model |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Google Gemini; no default model |

Example (Windows PowerShell): `$env:STAFF_PASSWORD="choose-a-password"; node server.js`
Example (Mac/Linux): `STAFF_PASSWORD=choose-a-password node server.js`

For OpenAI and Gemini pick a model from the provider's list that accepts **images**. Uploaded forms and documents
are sent to the provider you choose and billed to your account there. The AI buttons work for anyone who can reach
an open (no sign-in) server, so turn sign-in on before real use.

## How live updates work

* Each open page keeps a connection to the server. When someone saves, the server stores it in the database and
  pushes it to every other page at once (about a second, because typing is saved after a short pause).
* The bar at the top shows who else is online and a warning when someone is on the **same student**.
* People editing **different sections** at the same time (for example one the applicant details, another the
  guarantor) never overwrite each other. Two people changing the **same field** at the same moment: the last save wins.
* While you type in a field it is never changed under you; other fields update immediately.
* If the connection drops the page reconnects by itself, reloads the latest data and sends any edits you made meanwhile.

## Using MySQL

1. Create an empty database and a user (MySQL 5.7+/8 or MariaDB 10.4+):
   ```sql
   CREATE DATABASE metro CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER 'metro'@'%' IDENTIFIED BY 'a-strong-password';
   GRANT ALL PRIVILEGES ON metro.* TO 'metro'@'%';
   ```
2. In the project folder run `npm install` once.
3. Start with the address of the database:
   ```
   MYSQL_URL=mysql://metro:a-strong-password@localhost:3306/metro node server.js
   ```
   The start-up message shows `Database: mysql (...)`. The two tables (`students`, `settings`) are created automatically.
   If the password has special characters (`@ : / #`) write them percent-encoded in `MYSQL_URL`, or use the separate `MYSQL_*` settings.
4. **Already have data in SQLite?** Copy it once: `MYSQL_URL=... node scripts/migrate.js` (reads `DATA_DIR/metro.db`).
5. Look at the data with any MySQL tool, for example:
   `SELECT id, JSON_UNQUOTE(JSON_EXTRACT(data, '$.basic.name')) AS name, updated_by FROM students;`
6. **Check it against your own server** (takes a minute): create an EMPTY test database and run
   `TEST_MYSQL_URL=mysql://metro:pw@localhost:3306/metro_test npm test`. The same tests then also run on real MySQL
   (and **empty its tables**, so never point it at your real database).
7. Or run app and MySQL together in containers: from the project root, edit the `change-me` values in `docker-compose.yml`, then `docker compose up -d --build`.

Notes: a record is stored as JSON text in a `LONGTEXT` column, so it works the same on MySQL and MariaDB. While one
person's change is written, the row is locked, so simultaneous edits are never lost. Run **one** copy of the server:
live updates are sent from the server's memory, so two servers on one database would not see each other's events.

## Backups

* **SQLite:** `data/backups/` gets one consistent copy per day (newest 14 kept); to restore, stop the server and copy `metro.db` back.
* **MySQL:** use `mysqldump` (for example nightly: `mysqldump -u metro -p metro > metro-$(date +%F).sql`) or your host's backups.
* **Backup all** in the page downloads every student and the custom papers as one JSON file, on either database.
* Run **one** server per database.

## Putting it online

Netlify cannot run this: it has no permanent disk and does not keep connections open.
Use any host that runs Node.js with a permanent disk:

1. **An office computer** that stays on (simplest; staff use the address on the local network).
2. **A small VPS** (Linux): install Node 22.13+, copy the folder, run `node server.js` under `systemd` or `pm2`.
3. **Docker** (any host): from the project root, `docker compose up -d --build` (app + MySQL, see `docker-compose.yml`), or only the app with SQLite: `docker build -t combined-app .` then `docker run -p 4000:4000 -v metro-data:/data -e STAFF_PASSWORD=... combined-app`.
4. **Render, Railway, Fly.io**: create a web service from the project root, start command `node server.js`,
   and either add a **persistent disk** mounted at `DATA_DIR` (SQLite) or point `MYSQL_URL` at the host's managed MySQL.

Use HTTPS (the hosts above provide it, or put Caddy/nginx in front). If you use nginx, switch off buffering for
the live connection: `location /api/events { proxy_buffering off; proxy_read_timeout 1h; }`.
The sign-in token travels in the address of the live connection, so always use HTTPS with sign-in on.

## Excel forms (the school's own templates)

The most exact way to produce the school's papers: use the school's own Excel file, so the layout is never redrawn.

1. In the page, open **Excel forms** and upload the template (`.xlsx` or `.xlsm`). It is stored in the database.
2. The mapping screen opens: the sheet is drawn as a grid with the cell addresses. **Click a cell** and choose what fills it:
   * **Student data**: any field of your form. A date is already three fields (Year, Month, Day), so map each to its own cell; use `2 digits` to write 3 as 03.
   * **A check mark (✓)** when a field equals a value (for example sex = 男 puts ✓ in the box beside 男), or is not, or is one of a list, or has a value or is empty.
   * **Text**: fixed text that can contain fields, for example `{basic.birthYear}年{basic.birthMonth}月{basic.birthDay}日` for one cell holding the whole date, or `{appForm.address}`.
   Tick **Show this student's data in the cells** to see the result right in the grid before saving.
3. **Suggest with AI** proposes a mapping for the whole template (needs the AI settings above). Proposed cells have a dashed outline; check them, correct any, then **Save mapping**.
4. For any student, pick the sheets you want and press **Download .xlsx** or **Download .pdf**. Cells you mapped are always overwritten from the student's data (blank data clears the cell), so sample values in the template disappear.

Notes
* An `.xlsm` template is turned into a normal `.xlsx` in the download (the macro is removed). Formatting, merged cells, logos and page setup are kept.
* **PDF needs LibreOffice** on the server (`libreoffice-calc`; the Dockerfile installs it with CJK fonts). Set `SOFFICE_BIN` if it is not on the path, `PDF_TIMEOUT_MS` to change the 90 second limit. Without it the PDF button explains that it is not available; the Excel download still works.
* **PDF scale %** (on the mapping screen) shrinks the printout slightly. For the school's application workbook about **93** reproduces its original pagination (form a on 5 pages, every other form on 1 page; LibreOffice breaks pages a little differently from Excel).
* The PDF looks like the Excel file only if the fonts the template uses are installed on the server. Missing fonts (for example MS Gothic) are replaced and lines may wrap differently.
* The old on-screen papers (forms a–h drawn in the page) are still available; the Excel templates are the recommended way.
* Uploading and mapping templates is open to every signed-in user; with sign-in on only the admin can delete a template.

## The page (index.html, style.css, script.js)

Three plain files, no build step. Tailwind and Font Awesome load from their CDNs, so the browser needs internet access
(or replace those two lines in `index.html` with local copies).

* **Your form is the data.** Every input with a `name` is a field. Inputs with `data-sync` share one value on every tab
  (stored as `basic.<key>`, for example `basic.name`, `basic.birthYear`, `basic.sex`); all other fields are stored as
  `<tab>.<name>`, for example `appForm.birthPlace` or `academic.schoolName1`. Add or rename an input in `index.html`
  and it is saved, shared live and available in the mapping screen without touching `script.js`.
* **Blank by default.** Every drop-down starts empty and every text box starts empty.
* **Students.** The bar under the banner has the student list (search, New, Delete) and **Backup all**. Changes are saved a
  moment after you stop typing and appear on every other screen at once; two people in the same tab only overwrite each
  other if they edit the very same field at the same moment.
* **Excel templates.** Upload with **Upload Excel Template**, choose the template and sheets in the banner,
  **Map cells**, then **Download .xlsx** or **Download .pdf** (see the section above). The old PDF-coordinate code is gone.

Not in this version of the page: the on-screen drawn papers, custom papers made from photos, the translation sheets and the
paper language switch (they belonged to the earlier page; the Excel templates replace the drawn papers).

## Limits

No edit history or undo. No per-student permissions. SQLite is plenty for a school office (hundreds of students,
a few dozen people at once); choose MySQL if you already run it, want to back it up with your usual tools, or want other programs to read the data.
**Tested here:** Node 22, real browsers, SQLite, and the MySQL store against an in-memory stand-in for the driver (it checks the logic, the row locking and rollback, not that real MySQL accepts the SQL). **Not tested here:** a real MySQL/MariaDB server, Docker and hosting services: please run step 6 above on yours.
