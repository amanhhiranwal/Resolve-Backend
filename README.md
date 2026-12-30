# rise-lite backend

The server of rise-lite, a course builder: accounts and roles, the approval workflow, reports, courses,
uploads, and SCORM 1.2 / SCORM 2004 / xAPI / Web export. Node, Express and SQLite.

The editor is in [Resolve-Frontend](https://github.com/amanhhiranwal/Resolve-Frontend). Put the two side by
side, in folders named `backend` and `frontend`:

```bash
git clone https://github.com/amanhhiranwal/Resolve-Backend.git backend
git clone https://github.com/amanhhiranwal/Resolve-Frontend.git frontend
```

You need Node 22.13 or newer. In `backend`:

```bash
npm install
npm run setup    # creates .env with random passwords
npm run dev      # http://localhost:4321
```

Then start the frontend, open http://localhost:5173, and sign in with `ADMIN_EMAIL` and `ADMIN_PASSWORD` from
`.env`. [`.env.example`](.env.example) explains each setting. Never commit `.env`.

To use the app from port 4321 alone, run `npm run build` in `frontend`, then `npm start` here.

| Command | What it does |
| --- | --- |
| `npm test` | Runs the tests, on a temporary database |
| `npm run backup` | Copies the database (the server also does this daily) |
| `npm run restore -- <name>` | Puts a copy back; stop the server first |
| `npm run reset-password -- <email>` | Prints a temporary password for someone locked out |
