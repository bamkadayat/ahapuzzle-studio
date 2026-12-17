# AhaPuzzle Studio

Private content studio for AhaPuzzle: plan, review, schedule and track puzzles and quizzes.

**Status:** Phase 3 of 9, in progress. Login works. The content screens still use sample data, so nothing you do there is saved.

## Run it locally

You need Node.js 22 and pnpm.

```sh
pnpm install
cp -n .env.example .env.local   # then fill in the values
pnpm db:migrate
pnpm admin:setup
pnpm dev
```

Open http://localhost:3000.

## Environment variables

Copy `.env.example` to `.env.local` and fill in the values. `.env.local` is ignored by git. On Vercel, add the same names under the project's environment variables.

| Name | Value |
| --- | --- |
| `TURSO_DATABASE_URL` | Your database URL, starting with `libsql://` |
| `TURSO_AUTH_TOKEN` | A **database token**, created on the database's own page. An account API token doesn't work. |

To work without Turso, set `TURSO_DATABASE_URL="file:./local.db"` and leave the token empty.

## Database

Create or update the tables:

```sh
pnpm db:migrate
```

Each migration runs once, and a failed one is undone completely.

To change the schema:

1. Edit `prisma/schema.prisma`.
2. Write the SQL for the change to a new folder, such as `prisma/migrations/0002_name/migration.sql`:

   ```sh
   git show main:prisma/schema.prisma > /tmp/old.prisma
   pnpm prisma migrate diff --from-schema /tmp/old.prisma --to-schema prisma/schema.prisma --script
   ```

3. Read the SQL, then run `pnpm test` and `pnpm db:migrate`.

Never edit a migration that has already run. The first one contains two rules added by hand, so keep them if Prisma rebuilds the `Admin` or `ScheduledPost` table.

## Admin login

There is one account and no public registration. Create it, or reset its password, with:

```sh
pnpm admin:setup
```

This asks for an email and a password, and signs out every device. Sessions last 12 hours, or 30 days with "Remember me". After 5 failed tries, sign-in is blocked for 15 minutes.

## Checks

```sh
pnpm test
pnpm typecheck
pnpm lint
pnpm build
```

## Where things are

- `app/`: pages
- `components/`: reusable interface parts
- `lib/`: shared rules and formatting, including the approval workflow in `lib/workflow.ts`
- `server/data/`: the only place pages read data from
- `tests/`: tests for workflow, date and metric rules
