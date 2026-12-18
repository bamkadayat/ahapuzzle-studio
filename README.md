# AhaPuzzle Studio

Private content studio for AhaPuzzle: plan, review, schedule and track puzzles and quizzes.

**Status:** all 9 phases are done. Content comes in from ChatGPT, is reviewed and approved here, published or scheduled on Facebook as posts and Reels, and its numbers are read back from Facebook. Nothing is approved or published without an explicit action by the admin.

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
| `CLOUDINARY_URL` | Image storage, from your Cloudinary settings. It contains a secret. |
| `CLIENT_IP_HEADER` | The header your host uses for the visitor's address. See `.env.example`. |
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

### Rules for queries

- Use Prisma's methods, or the `$queryRaw` template with `${values}`. Never build SQL from strings. Lint blocks the unsafe methods.
- Filter and sort on indexed columns, select only the columns you need, and limit every list.
- Check a new query's plan in `tests/queries.test.ts`.

## Admin login

There is one account and no public registration. Create it, or reset its password, with:

```sh
pnpm admin:setup
```

This asks for an email and a password, and signs out every device. Sessions last 12 hours, or 30 days with "Remember me". After 5 wrong passwords in a row, that email is blocked for 5 hours. Devices that are already signed in stay signed in.

### Security decisions

- **Passwords** are hashed with scrypt at OWASP's recommended settings. Like Argon2id it is memory-hard, and it is built into Node.js, so it adds no dependency.
- **The block is stored in the database**, so it holds across servers and restarts. One SQL statement counts the try and reads the block, so parallel guesses can't slip through.
- **Unknown emails behave the same** as the real one: same messages, same delay, same block.
- **Emails and addresses are stored as keyed hashes** in the login tables. The key is `TURSO_AUTH_TOKEN`, so changing that token also clears current blocks.
- **A second limit covers each visitor address:** 20 failed tries in 15 minutes, whatever emails they use.
- **Anyone who knows the admin email can trigger the block.** That is the cost of blocking by email, so keep the address private.

If you're locked out, run `pnpm admin:setup`. It removes the block.

### Security review (Phase 9, 2026-12-18)

Checked across the whole app:

- **Every server action and route checks the login first.** The two exceptions are signing in (behind the limits above) and the Facebook callback, which accepts nothing unless its one-time state matches the admin's session.
- **SQL:** Prisma's query API everywhere, plus three tagged-template queries in the login code, which Prisma sends as parameters. No SQL is built from strings.
- **Input:** every action validates with Zod on the server, whatever the browser checked.
- **Secrets stay on the server.** Files holding them import `server-only`, so the build fails if browser code ever imports them. Facebook tokens are stored encrypted (AES-256-GCM, each labelled with its purpose). Logs record only an error's type, never its message, which could contain a token.
- **Session cookie:** HttpOnly, Secure in production, SameSite=Lax. Logout is a POST, so another site can't sign you out.
- **Uploads:** each signature allows one new file with a random name, image formats or MP4 only, never overwriting. The server then checks what Cloudinary really stored.
- **Headers:** no framing, no type sniffing, same-origin referrers; Netlify adds HSTS. There is no script policy beyond that: React escapes all text, and a nonce-based policy would stop pages from being cached.
- **Dependencies:** `pnpm audit --prod` found no known vulnerabilities.
- **To check on the host:** `CLIENT_IP_HEADER` must name a header visitors can't set (`x-nf-client-connection-ip` on Netlify). Otherwise the per-visitor limit can be dodged; the per-email lock still holds.
- **Secrets that were once shown in a chat** should be replaced: the Turso token, the Cloudinary secret, the Meta app secret and `TOKEN_ENCRYPTION_KEY` (changing that key means connecting Facebook again).

## Saving content

- The server checks every field in `server/content/input.ts`. The limits in the form are only a convenience.
- A save must name the version it started from. If that version is out of date, nothing is saved, so one tab can't overwrite another.
- Editing approved content returns it to Draft. Scheduled and published content can't be edited or deleted.
- Deleting can't be undone. The activity log keeps the title.
- A change and its activity record are saved together, or not at all.

## Publishing to Facebook

- **Publish to Facebook** appears only on approved posts. It shows exactly what will be posted and asks first. Nothing is published on a timer.
- With an image, Facebook gets the image link and the caption. Without one, the question and options go in the text. WebP images are sent as JPEG.
- Each attempt is saved before Facebook is asked, and only one can be open per item, so a double click can't post twice.
- Content becomes Published only when Facebook returns a post ID.
- Netlify stops a request after about 10 seconds, so Facebook gets 8.5. If no answer comes, the result is unclear: the item is locked until you check the Page and say whether the post is there. Nothing is retried by itself.
- Reels can have their video uploaded (MP4, up to 8 MB, portrait 9:16, 3 to 90 seconds) and are published as Facebook Reels, now or scheduled. See below.
- **Remove from Facebook** deletes a published post on the Page. Studio keeps the item and sets it back to Approved, so it can be published again. A post already deleted on Facebook is recorded the same way.
- **Delete** on a published item deletes the post on the Page, then the item in Studio. If Facebook refuses or doesn't answer, nothing is deleted. The activity log keeps a line with the title.
- The Meta app must be **Live**, or only people with a role in the app see the posts.

## Scheduling on Facebook

- **Schedule** appears on approved posts once Facebook is connected. You pick a date and time in Europe/Oslo time, from 15 minutes to 29 days ahead, and Facebook publishes it at that time by itself, even when Studio is closed.
- A scheduled item can't be edited, deleted or published now, so it can't be posted twice. **Change date** moves it on Facebook first. **Cancel schedule** deletes it from Facebook's schedule and sets the item back to Approved. Neither works in the last minute before its time.
- Whenever you open Studio, at most once a minute, it asks Facebook about posts whose time has passed. Published ones become Published here with their link. One deleted on Facebook goes back to Approved. A time moved in Meta Business Suite is followed.
- If Facebook doesn't answer when you schedule, **Check Facebook** looks for the post among the Page's scheduled posts and records what it finds.
- Reels can be scheduled the same way.

## Reels

- Facebook fetches the video from Cloudinary and processes it, which takes about a minute, longer than one request may last on Netlify. So a Reel goes in steps: Studio creates it on Facebook and gives the video link, then the open page checks every few seconds, sends the finish step once Facebook has the file, and records the Reel as Published (or Scheduled) once Facebook confirms.
- While a Reel is on its way the item is locked. **Stop** deletes it from Facebook and keeps the item Approved.
- If Facebook refuses or can't process the video, the video is deleted on Facebook and the item stays Approved. The activity log says why.
- The description is the caption and hashtags; the video shows the puzzle.
- Facebook reports `published: true` for a Reel before it is finished, so Studio only trusts its publishing step (tested on the real Page, 2026-12-18).
- Facebook allows 30 Reels a day through the API.

## Analytics

- Opening Analytics updates the numbers from Facebook: at most 5 posts per request, each at most once an hour. **Update now** asks again for the newest posts.
- Reach is "viewers" and views is "views" in Facebook's terms (`post_total_media_view_unique` and `post_media_view`, lifetime). Reactions, comments and shares come from the post. A Reel's numbers come from its post.
- A number Facebook doesn't give is stored and shown as "Not available", never as 0. Facebook leaves out the share count when nothing was shared, which is stored as 0.
- One row a day per post is kept, so the history stays small.
- Needs the `read_insights` and `pages_read_user_content` permissions, in the app's use case and in the Login configuration. Without them publishing still works, and Analytics asks you to connect again.

## Import from ChatGPT

ChatGPT creates the content. Studio receives, reviews, approves, publishes and measures it, and never generates content itself.

1. In Studio, open **Content > Import from ChatGPT** and copy the instructions. Paste them into ChatGPT once per chat or project.
2. Copy the block ChatGPT writes, paste it into Studio and select **Check**.
3. Choose the items to keep and save them as drafts. Then add images and send them for review.

- ChatGPT writes one JSON block in a fixed format (`lib/import-instructions.ts`). The server checks it with the editor's own rules.
- Imports only add new drafts. They can't change, approve, schedule or publish anything.
- A puzzle with the same question and answer gives a warning. Reworded puzzles aren't recognised.
- The original from ChatGPT is kept unchanged in `ContentImport`, also after the draft is edited or deleted.
- Content is English or Norwegian, and a post or a Reel. Reel scripts can be edited. Video upload isn't built yet.

## Approval

- Draft, Needs review, Approved. Each step needs a confirmed click, and the activity log records it.
- Content needs a question or an image, an answer and a caption before it can be reviewed or approved. Multiple choice also needs two options.
- An approval names the version on screen. If the text changed since, the approval is refused.
- Editing approved content removes the approval.

## Facebook

Connecting never publishes anything.

1. In the Meta app, add the value of `META_REDIRECT_URI` as a valid OAuth redirect URI.
2. Set `META_APP_ID`, `META_APP_SECRET`, `META_REDIRECT_URI` and `TOKEN_ENCRYPTION_KEY` (see `.env.example`).
3. Run `pnpm db:migrate`.
4. Open Settings and select **Connect Facebook**.

How it is protected:

- Each login uses a random state that works once, for ten minutes, and only for the session that started it.
- Tokens are encrypted with AES-256-GCM before they are stored. They are used only on the server.
- The personal token is deleted when a Page is chosen. An unused one stops working in the app after an hour.
- Disconnecting deletes the stored data and withdraws the permission at Facebook.

## Images

Image files are in Cloudinary. The database holds only their link and details.

- The browser sends a file straight to Cloudinary, because Netlify limits uploads to about 4.5 MB. The server signs each upload first. The signature allows one image, under a name the server picked.
- `CLOUDINARY_URL` holds the API secret and stays on the server. The browser sees only the API key, which can't do anything without a signature.
- After an upload, the server asks Cloudinary what was stored instead of trusting the browser.
- Anyone with an image's link can open it, also before it is published. The names are long and random, so links can't be guessed.
- Images are saved again on arrival, at most 4096 pixels wide or high. This removes hidden details, such as where a photo was taken.
- An image that content uses can't be deleted.

## Deploying

The site runs on Netlify. Each production deploy costs 15 credits, and the free plan has 300 a month (about 20 deploys); running the site costs far less.

1. Merge the finished work into `main`. Bundle small changes with a bigger feature rather than deploying them alone.
2. If the work adds a migration, run `pnpm db:migrate` against the live database first. Migrations only add columns, so the running site keeps working.
3. Deploy: automatically on merge, or with builds stopped (Site configuration → Build & deploy) through **Deploys → Trigger deploy**.
4. Open the live site and check the change.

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
