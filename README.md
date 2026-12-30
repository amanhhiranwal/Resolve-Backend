# rise-lite

An original, block-based course builder for Makerspace Masters. A team writes, checks and builds
courses together, and downloads them as **SCORM 1.2, SCORM 2004, xAPI or Web** packages. It contains no
Articulate, Rustici or other third-party course code.

This repository is the server, and the guide to the whole app. The editor is in
[Resolve-Frontend](https://github.com/amanhhiranwal/Resolve-Frontend).

## Run it

You need Node 22.13 or newer. The two repositories go side by side, in folders named `backend` and `frontend`:

```bash
git clone https://github.com/amanhhiranwal/Resolve-Backend.git backend
git clone https://github.com/amanhhiranwal/Resolve-Frontend.git frontend
(cd frontend && npm install)
cd backend && npm install && npm run setup
```

`npm run setup` creates `.env` with random passwords. Commands in this guide are run in `backend`, unless they
say otherwise. Then choose one:

| | Command | Open |
| --- | --- | --- |
| Working on the code | `npm run dev` in `backend`, and `npm run dev` in `frontend` | http://localhost:5173 |
| Using the app | `npm run build` in `frontend`, then `npm start` in `backend` | http://localhost:4321 |

Sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD` from `backend/.env`. Change the password from the menu
under your name, then add your team under **People**.

- `npm run seed:demo` adds a sample module, projects and one person per role (password: `DEMO_PASSWORD`).
- `npm test`, in either folder, runs its tests. The server's use a temporary database; one needs Chrome, and is
  skipped without it.

**From another device:** open `http://<this computer’s IP>:4321` (or `:5173` in development). The server
prints the address when it starts. Set `HOST=127.0.0.1` in `.env` to allow this computer only.

## Settings and secrets

All settings live in **`backend/.env`**, and nowhere else. [`backend/.env.example`](.env.example)
explains each one. The file is ignored by git, readable only by you, and never sent to the browser.
[`backend/config/config.js`](config/config.js) is the only code that reads it.

**Two kinds of database.** With `DB_HOST` in `.env`, the data is kept in PostgreSQL 14 or newer, in the database
`DB_NAME`, which must exist. Without it, in a SQLite file, which needs no setup. `database/` answers the same calls
for both. Only one server may use a database at a time. Data isn’t moved from one kind to the other.

SQLite has no user name or password of its own: whoever can read the file
can read the data, so `.env` holds its location and the server keeps the file readable only by you.

**Many people at once.** The database is opened once, when the server starts, through a connection pool
([`connectionPool.js`](database/connectionPool.js)): several connections that read at the same
moment (`DB_POOL_SIZE`, 4 by default) and one that writes. SQLite allows one write at a time, so writes
wait their turn for a few milliseconds. PostgreSQL works the same way here, so that rules such as “there is always
a Super Admin” hold ([`postgresPool.js`](database/postgresPool.js)).

## Roles

| Role | What they do |
| --- | --- |
| **Super Admin** | Everything: people, the workflow, every project and every report. |
| **ID/CC** | Create modules and projects, choose their teams, build the course. |
| **SME** | Add texts, pictures, videos, sound and files on a simple screen, then send them on. |
| **QA** | Check the course, then approve it or ask for changes. |

Everyone except a Super Admin sees only the projects they are on the team of. An SME has just two pages:
their own work and their own report. Any of the three can do any
step the workflow gives their role. A project can be deleted by a Super Admin, or by the ID/CC who created
it while they still have that role and are on its team.

Projects are organised as **Module → Sub-module → Project**. A project is one course, and can also sit
directly in a module.

## Workflow

Every project follows the same workflow, drawn on the **Workflow** page. The standard one is:

```
Write content  ⇄  Check content  ⇄  Build course  ⇄  Final check  →  Completed
    SME               QA               ID/CC             QA
```

- Only the role of the current step can edit the course (if that step allows it) or pass it on. The
  project’s name is part of the course, so it follows the same rule.
- Sending work back needs a note saying what to change. The next person sees it on **My work**.
- A course can be downloaded once it is completed. A Super Admin can download it at any time.

A Super Admin can change it: add, rename, move or delete steps, draw arrows between them, and choose who
does each. It is checked before it is saved, so no project can get stuck. If a deleted step still has
projects in it, you choose where they go.

The rules are in [`workflowService.js`](services/workflow/workflowService.js), without any database or web code.

### Who gets the work

Nobody has to hand out projects. When a project is at a step and nobody on its team has that role, the
person with the role who has the least work gets it: fewest projects waiting now, then fewest steps still
to come, then whoever has gone longest without a new one. SMEs are picked when a project is created, QA and
ID/CC when it reaches them. Whoever creates a project can also choose people.

- Once picked, someone stays on the project, so corrections go back to a person who knows it.
- If someone leaves or changes role, whatever waits for them goes to somebody else. If nobody has the role
  yet, the project waits and is given out as soon as someone does.
- **My work** is in order: what is due soonest, then first come, first served.

The counting is in [`workloadService.js`](services/project/workloadService.js).

## Reports

Everyone has a report on their own work; a Super Admin also sees everyone’s.

- **Overview**: progress, what is late and what needs attention.
- **Projects**: search by project, module, person or note, filter by state, step, module and dates, sort by
  any column, and open the full history of each one.
- **People** (Super Admin): how much each person has to do, has done, and how quickly.
- **Activity**: everything that happened, searchable by words, kind, person and dates. People other than a
  Super Admin find only what happened in their own projects.

| Figure | How it is counted |
| --- | --- |
| **Steps finished** | Steps this person passed on, out of those plus the ones left. A step that is sent back is left to do again. |
| **Steps left** | Steps for this person’s role still ahead, in projects they are on the team of. |
| **Waiting now** | Projects at this person’s step today. |
| **On schedule** | Projects with a due date that are not late. |
| **Average time per step** | From when a project reached this person until they passed it on. |

If two people share a role on one project, the step counts as left for both until one of them does it.
Each table can be downloaded as CSV, with exactly the rows that are shown. The counting is in [`reportService.js`](services/report/reportService.js).

## Security

- Passwords are hashed with scrypt and are at least 10 characters. A password a Super Admin sets for
  someone must be changed at first sign-in. Repeated wrong passwords are blocked for a while.
- The session cookie can’t be read by scripts, and the database stores only a hash of it.
- Every request is checked on the server for role, team and current step. Projects you are not on look as
  if they don’t exist.
- Requests from other websites are refused, and a strict content security policy limits what pages can run.
- Uploads must really be the image, video or audio type they claim, and need a sign-in to open.
- Courses and saved blocks are checked before they are saved ([`courseRules.js`](services/course/courseRules.js)),
  so one damaged or unsafe value can’t break the page for everyone else.
- There is always at least one Super Admin.
- Leaving the editor waits until everything is saved, uploads included. If it can’t be, the author is asked first.
- Two people editing the same course can’t overwrite each other without being told.
- The database is copied to `data/backups` every day, and before each upgrade of its format.

**Use HTTPS for anything beyond your own computer.** Over plain `http://`, others on the same network could
read passwords as they are sent. [On a server](#on-a-server) sets it up.

## On a server

You need a Linux server with Docker (Compose 2.30 or newer), a domain name that points to it, and ports 80
and 443 open. Clone both repositories there, side by side as above. Then, in `backend`:

1. Copy `.env.example` to `.env` and fill in `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `DOMAIN` and `TZ`.
2. Run `docker compose up -d --build` (`npm run deploy` does the same).
3. Open `https://<your domain>`, sign in, and choose a new password when asked.

This starts the app, and [Caddy](https://caddyserver.com) in front of it, which gets and renews the HTTPS
certificate. Secure cookies and the other settings for a server are already set in
[`compose.yaml`](compose.yaml). Everything people make is in the Docker volume `data`.

**To update,** run `git pull` in both folders, then the same command. People can’t save for a few seconds; the
editor keeps their changes and tries again. To go back a version, restore the copy made before the upgrade.

**Without Docker,** run `npm run build` in `frontend`, then in `backend` `NODE_ENV=production npm start` under something that restarts it,
behind a proxy with HTTPS that passes on the `Host` header. Set `HOST=127.0.0.1`, `SECURE_COOKIES=true` and
`TRUST_PROXY=true`. If other sign-ins show the proxy’s address in the log, `TRUST_PROXY` is off.

### On a server that also runs other sites

[`deploy/`](deploy) is for a server where nginx and PostgreSQL already run, and every push to `main` goes live by
itself. In both repositories, GitHub Actions ([`deploy.yml`](.github/workflows/deploy.yml)) runs the tests, and then
asks the server to install that commit. The key it uses can do nothing else.

On the server, [`resolve-deploy`](deploy/resolve-deploy) copies the database, builds the new version, starts it, and
waits until it answers. If it doesn’t, the version before is put back and the pipeline turns red. To go back later,
re-run the pipeline of an older commit; the database stays as it is.

| | |
| --- | --- |
| Everything | `/var/www/masters-resolve`: `.env`, `data/media`, `data/backups`, and both repositories |
| Commands | in that folder: `docker compose logs -f app`, `docker compose exec app npm run backup` |
| Address | [`nginx.conf`](deploy/nginx.conf), once a domain points to the server. Until then the app answers only on the server itself |
| GitHub secrets | `DEPLOY_KEY`, `DEPLOY_HOST`, `DEPLOY_KNOWN_HOSTS` |

`compose.yaml` and `resolve-deploy` on the server are copies owned by root: a push can’t change them.

### Backups

The server copies the database once a day to `backups`, beside the database, checks the copy, and keeps the last
`BACKUPS_KEPT` (14). **These are on the same disk, so also copy them to another place, together with the
media folder.** Uploaded files are never changed, so copying the new ones is enough.

| | On your computer | In Docker |
| --- | --- | --- |
| Copy now | `npm run backup` | `docker compose exec app npm run backup` |
| List, restore | `npm run restore`, `npm run restore -- <name>` | `docker compose stop app`, then `docker compose run --rm app npm run restore -- <name>`, then `docker compose start app` |
| Copy everything elsewhere | copy `data` and the media folder | `docker compose cp app:/data ./rise-lite-copy` |

Restoring needs the server to be stopped, and keeps the database it replaces.

### Keeping an eye on it

- `GET /api/health` answers 200 while the app and its database work, 503 if they don’t. Point an uptime
  monitor at it.
- In production, the log has a line per request (time, address, request, answer, duration, person), and every
  error in full. See it with `docker compose logs -f app`.
- Uploads stop when less than 1 GB is free, so that people can still save.
- Locked out? `npm run reset-password -- <email>` prints a temporary password; in Docker, put
  `docker compose exec app` before it.

## Code map

```
backend/
├── server.js, app.js    starts the server; puts the app together
├── config/              reads .env
├── routes/              which address calls which controller
├── controllers/         reads the request, asks a model or service, sends the answer
├── models/              all SQL, one model per kind of record
├── services/            the rules and longer jobs: workflow, permissions, reports, exports, backups
├── middleware/          sign-in check, project access, uploads, security headers, errors
├── database/            the connection pool, and upgrades of the database
├── utils/               small helpers: checking input, error types
├── runtime/             the player that ships inside every course
└── scripts/  tests/

frontend/src/
├── App.jsx, router.jsx  which page to show
├── api.js               every call to the backend
├── pages/               My work, Courses, Reports, Workflow, People
├── project/             one open project: editor, review view, team and history, hand-over
├── workflow/            the workflow drawing (React Flow)
├── state/               the course being edited: changes, undo, autosave
├── blocks/              what each block is and how it is edited; library/ has the ready-made ones
├── components/          editor parts; ui/ has buttons and dialogs, charts/ the gauges and bars
├── auth/  dialogs/
└── styles/global.css    colours, type and sizes
```

### How a request travels

Each part of the app has its own folder, with the same name in every layer. Signing in, for example:

```
routes/auth/authRoutes.js             POST /api/auth/login
  → controllers/auth/authController.js    checks the input, sends the answer
    → services/auth/passwordService.js      compares the password
    → models/user/userModel.js              finds the person in the database
      → database/index.js                     the one shared pool
```

To add a feature: write its SQL in `models/`, its request handling in `controllers/`, its address in
`routes/`, and add it to [`routes/index.js`](routes/index.js). Rules that need more than a few
lines go in `services/`.

## Blocks

| Group | What is in it |
| --- | --- |
| Text, Statement, Quote, List | Paragraphs, headings, columns, callouts, checklists, tables |
| Image, Gallery, Video, audio and files | Pictures, carousels, uploads, voice recording, YouTube and Vimeo, downloads |
| Interactive | Accordion, tabs, process, timeline, flashcards, labelled picture, sorting, scenario, buttons |
| Knowledge check | One answer, several answers, typed answer, matching |
| Survey, Chart, Divider | Feedback and reflection; bar, line and pie; lines, spacers and **Continue** |
| Ready-made | Introductions, comparisons, conversations, diagrams, people, prompts and more, built from the blocks above |

**Add a block type:**

1. Describe it in `textBlocks.js`, `visualBlocks.js` or `interactiveBlocks.js` in
   [`frontend/src/blocks`](https://github.com/amanhhiranwal/Resolve-Frontend/tree/main/src/blocks): its name, starting content and the fields of its panel.
2. Draw it in `blocks-content.js` or `blocks-activities.js` in [`backend/runtime`](runtime), and
   style it in `blocks.css`. If learners can act on it, add that to `interactions.js`.
3. Offer it in [`blocks/library`](https://github.com/amanhhiranwal/Resolve-Frontend/tree/main/src/blocks/library).
4. If it holds a list or a file under a new name, add that name in
   [`courseRules.js`](services/course/courseRules.js), or the server will refuse to save it.

The editor, preview and exports all use the same drawing code. Any `media/...` path in a block is found
and packed on export.

**Rich text is sanitized at render.** Because an exported package runs its HTML inside the learner's
LMS, the runtime passes every rich-text body through a strict allowlist sanitizer (`sanitizeHtml` in
[`blocks.js`](runtime/blocks.js)) — only safe tags, a short list of inline style props, and
`http(s)/mailto/relative` link targets survive; `<script>`, event handlers, `javascript:` URLs and
unknown tags are dropped. Plain-text blocks authored before rich text still render via the old
paragraph path. The preview also escapes `<` when embedding the course inline, so content containing
`</script>` can't break the page.

**Quiz data model.** Choices are `{ id, text }` and the correct `answer` is stored as a **choice id**,
not an index — so reordering choices never changes which one is correct. Legacy quizzes
(`choices: string[]` + numeric `answer`) are migrated to the new shape when opened in the editor, and
the runtime player ([`renderQuiz`](runtime/blocks.js)) renders **both** shapes, so packages exported
before the migration still score correctly.

### Brand and palette

The app and its courses use five colours: black, white, `#5c72b7`, `#9acd6b` and `#f04236`. Lines and
secondary text are black at reduced strength. The choices offered to authors are in
[`colors.js`](https://github.com/amanhhiranwal/Resolve-Frontend/blob/main/src/colors.js); interface tokens are in `styles/global.css`; the player's are in
`player.css`. `brand()` in [`blocks.js`](runtime/blocks.js) maps any other stored colour to the
nearest of the five when a course is shown, without changing the saved course. `cover()` in the same
file draws the course covers. Type is Montserrat and Work Sans, bundled in
[`backend/runtime/fonts`](runtime/fonts) and copied into every export, so nothing is loaded
from another site.

### Templates and the block library

**New project** offers an empty course, an empty microlearning (one page), or a template. The templates are
in [`courseTemplates.js`](services/course/courseTemplates.js); add one there and it appears.

**All blocks** opens the library: groups on the left, examples on the right, and a search. The bookmark on
a block saves it under **Saved**, for the whole team.

Clicking a block opens a panel: **Content** changes what it says, **Style** its layout, background and
spacing. Dragging, or the arrows on a block, change the order.

**Module colour.** Each module has an optional colour (`modules.color`), set when it's created or from
the dot beside its name (Super Admin and ID/CC). It marks the module in Courses and is the default
accent for its courses in the editor, preview and exports. A course with its own accent colour keeps
it; choose **Module colour** under **Theme** to go back to inheriting.

### Theme and course settings

**Theme** holds the course colour, page background, cover layout and picture, heading font, lesson title
style, and whether the outline starts open. **Settings** holds the rest:

| Setting | Effect |
| --- | --- |
| **Description**, **Author** | Shown on the cover. The description is also written to `tincan.xml` (xAPI). |
| **Navigation** | `free` (jump anywhere) or `sequential` (later lessons stay 🔒 locked until reached). |
| **Passing score** | When enabled, SCORM reports `passed`/`failed` (1.2 `lesson_status`, 2004 `success_status`) against this threshold; off → plain completion. |
| **Lock lessons until quizzes are passed** (`requireQuiz`) | With Sequential navigation, a lesson's **Next** button stays disabled until every quiz in that lesson is answered correctly — then the next lesson unlocks. |
| **Reveal content after quizzes** (`gateContent`, default on) | Blocks placed **below a quiz** stay hidden until that quiz is answered correctly, revealing section by section (each quiz opens a nested gate). |

### Lessons, sections and quizzes

Lessons can be grouped under **sections**. A **quiz** is a lesson that asks one question at a time and ends
with a score; it can give each learner a number of questions drawn at random. Each lesson has settings,
beside its title:

| Setting | Effect |
| --- | --- |
| **Subtitle** | Rendered as a lesson header (title + subtitle) at the top of the lesson in the player. |
| **Optional** | The lesson still ships, but is **excluded from completion progress** — progress is measured over required lessons only (`done / required`), so skipping an optional lesson can still reach 100%. Shown with an `OPTIONAL` pill in the player nav. |
| **Draft** | Authoring-only. Draft lessons are **excluded from the exported package** (and their draft-only media is left out), but still appear in the editor and in Preview so you can keep working on them. Marked with a `Draft` chip in the lesson rail. |

Draft filtering happens in the exporter ([`exportService.js`](services/export/exportService.js)): it builds the published
model from `lessons.filter(l => !l.draft)`, falling back to all lessons if that would be empty.

## How courses are made and played

1. **Authoring** — You build a course out of *blocks* (text, pictures, activities, questions).
   Nothing is saved as HTML; each project's course is a structured model stored in the SQLite database
   (`projects.course_json`), and your uploaded media lands in the media folder set in `.env`.
2. **Runtime** — `backend/runtime/` holds a **generic player**: `player.js` renders the course model into
   the DOM using the block renderers in `blocks.js`, and `scorm-api.js` is the tracking driver. This bundle is identical in every export —
   only the data differs. The player is animated: lessons **slide in** in the direction of travel
   (next/back), blocks stagger in, the sidebar **progress bar fills** smoothly, accordions ease their
   height open (CSS `grid-template-rows` 0fr→1fr), quiz answers **shake** (wrong) or **pop** (correct),
   tab/hotspot reveals fade, and the finish screen scales in — all disabled under
   `prefers-reduced-motion`. A slim **vertical progress bar on the right edge** fills with course
   completion, alongside the horizontal bar in the sidebar.
3. **Export** — `backend/services/export/exportService.js` serializes your course to `data/course.js`
   (`window.__COURSE__ = {...}`), copies the generic runtime + only the media you used, writes the
   manifest (`imsmanifest.xml` for SCORM, `tincan.xml` for xAPI), and zips it with everything at the
   **root** so an LMS finds the manifest immediately.

## Exported package layout

```
course.zip
├── imsmanifest.xml      # SCORM descriptor (or tincan.xml for xAPI)
├── index.html           # entry shell the LMS launches
├── lib/
│   ├── player.js        # generic renderer (same for every course)
│   ├── blocks*.js       # draw each block and clean rich text
│   ├── interactions.js  # answers, sorting, scenarios, surveys
│   ├── player.css, blocks.css
│   ├── scorm-api.js     # SCORM and xAPI tracking (auto-detects host)
│   └── fonts/           # Montserrat and Work Sans, so nothing loads from another site
├── data/
│   └── course.js        # YOUR course: window.__COURSE__ = {...}
└── media/               # only the assets this course references
```

The exported course also plays by **double-clicking `index.html`** (standalone mode — tracking
becomes a no-op, everything else works).

## Tracking

The single `backend/runtime/scorm-api.js` driver auto-detects the host, in this order:

- **SCORM 2004** (3rd/4th Ed.): finds `API_1484_11` up the window chain; reports
  `cmi.completion_status`, `cmi.success_status` (passed/failed vs `passingScore`),
  `cmi.score.scaled` (−1..1), `cmi.progress_measure`, `cmi.location` (resume), and
  `cmi.session_time` (ISO-8601). Uses `Initialize` / `SetValue` / `Commit` / `Terminate`.
- **SCORM 1.2**: finds `API`; reports `lesson_status`, `score.raw`, `lesson_location`, and
  `session_time` (HHHH:MM:SS). Uses `LMSInitialize` / `LMSSetValue` / `LMSCommit` / `LMSFinish`.
- **xAPI**: reads `endpoint`/`auth`/`actor` launch params and POSTs `launched` / `progressed` /
  `scored` / `completed` statements to the LRS.
- **Standalone**: no host detected → no-ops, course still runs.

`passingScore` is an optional top-level field on the course model. When present, SCORM reports
pass/fail; when absent, it reports plain completion.

**PDF:** Download → PDF opens a printable page with every lesson written out; save it from the browser’s
print window.

## Extending

- **Block type:** see [Blocks](#blocks).
- **Workflow step:** no code needed, use the Workflow page.
- **Role:** add it to `ROLES` in [`workflowService.js`](services/workflow/workflowService.js) and in [`format.js`](https://github.com/amanhhiranwal/Resolve-Frontend/blob/main/src/format.js), then give it
  steps on the Workflow page.
- **Database change:** add a step to the list of upgrades in both
  [`database/migrations.js`](database/migrations.js) and [`database/postgresMigrations.js`](database/postgresMigrations.js);
  it runs once. SQL in `models/` has to suit both databases: the pipeline runs the tests on each.
- **cmi5:** add a manifest template and a driver in `backend/runtime/scorm-api.js`.
