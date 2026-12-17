# AhaPuzzle Studio

Private content studio for AhaPuzzle: plan, review, schedule and track puzzles and quizzes.

**Status:** Phase 2 of 9. All screens work with sample data. Nothing is saved, and there is no login yet, so don't deploy this with real content.

## Run it locally

You need Node.js 22 and pnpm.

```sh
pnpm install
pnpm dev
```

Open http://localhost:3000.

## Environment variables

Copy `.env.example` to `.env.local` and fill in the values. `.env.local` is ignored by git. On Vercel, add the same names under the project's environment variables.

The app doesn't read these values until Phase 3.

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
