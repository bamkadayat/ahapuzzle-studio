import { createInterface } from "node:readline";
import { Writable } from "node:stream";
import { createClient } from "@libsql/client";
import { hashPassword, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "../server/auth/password.mjs";

const { TURSO_DATABASE_URL: url, TURSO_AUTH_TOKEN: authToken } = process.env;

function fail(message) {
  console.error(message);
  process.exit(1);
}

if (!url) fail("TURSO_DATABASE_URL is missing. Add it to .env.local.");

// Everything typed is hidden while `muted` is true.
let muted = false;
const output = new Writable({
  write(chunk, _encoding, done) {
    if (!muted) process.stdout.write(chunk);
    done();
  },
});
const input = createInterface({ input: process.stdin, output, terminal: process.stdin.isTTY });
const lines = input[Symbol.asyncIterator]();

async function ask(question, hidden = false) {
  process.stdout.write(question);
  muted = hidden;
  const { value, done } = await lines.next();
  muted = false;
  if (hidden) process.stdout.write("\n");
  if (done) fail("\nCancelled. Nothing was changed.");
  return value;
}

const db = createClient({ url, authToken: authToken || undefined });
try {
  const existing = (await db.execute(`SELECT "email" FROM "Admin" WHERE "id" = 1`)).rows[0];
  if (existing) console.log(`This replaces the login for ${existing.email} and signs out every device.`);

  const email = (await ask("Email: ")).trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) fail("That isn't a valid email address.");

  const password = await ask(`Password (at least ${MIN_PASSWORD_LENGTH} characters, hidden): `, true);
  if (password.length < MIN_PASSWORD_LENGTH) fail(`Use at least ${MIN_PASSWORD_LENGTH} characters.`);
  if (password.length > MAX_PASSWORD_LENGTH) fail(`Use at most ${MAX_PASSWORD_LENGTH} characters.`);
  if ((await ask("Type the password again: ", true)) !== password) fail("The passwords don't match.");

  const passwordHash = await hashPassword(password);
  const now = new Date().toISOString();
  await db.batch(
    [
      {
        sql: `INSERT INTO "Admin" ("id", "email", "passwordHash", "createdAt", "updatedAt") VALUES (1, ?, ?, ?, ?)
              ON CONFLICT ("id") DO UPDATE SET "email" = excluded."email", "passwordHash" = excluded."passwordHash", "updatedAt" = excluded."updatedAt"`,
        args: [email, passwordHash, now, now],
      },
      `DELETE FROM "Session"`,
      `DELETE FROM "LoginLock"`,
      `DELETE FROM "LoginAttempt"`,
    ],
    "write",
  );
  console.log(`Done. You can now sign in as ${email}.`);
} catch (error) {
  if (String(error.message).includes("no such table")) fail("The tables don't exist yet. Run `pnpm db:migrate` first.");
  fail(`Setup failed: ${error.message}`);
} finally {
  input.close();
  db.close();
}
