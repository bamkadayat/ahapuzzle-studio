import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/login-form";
import { FullLogo } from "@/components/shell/logo";
import { getAdmin } from "@/server/auth/session";

export const metadata: Metadata = { title: "Sign in" };

/** Sends someone who is already signed in to the dashboard. */
async function SkipIfSignedIn() {
  let admin = null;
  try {
    admin = await getAdmin();
  } catch {
    // The database is unreachable. The form still shows, and explains this on submit.
    return null;
  }
  if (admin) redirect("/");
  return null;
}

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh place-items-center px-4 py-12 sm:px-8">
      <div className="w-full max-w-xl">
        <section className="rounded-3xl border bg-cornsilk p-6 sm:p-12">
          <FullLogo className="mx-auto mb-5 h-auto w-28 sm:w-32" />
          <h1 className="text-center text-3xl font-extrabold tracking-tight sm:text-4xl">Sign in</h1>
          <p className="mt-2 text-center text-lg">For the AhaPuzzle team only.</p>
          <p className="mt-2 text-center">
            Here for puzzles?{" "}
            <a href="https://www.facebook.com/AhaPuzzle" className="font-semibold text-olive underline underline-offset-2 hover:text-forest">
              Play on our Facebook Page <span aria-hidden>→</span>
            </a>
          </p>
          <LoginForm />
          <Suspense>
            <SkipIfSignedIn />
          </Suspense>
        </section>
      </div>
    </main>
  );
}
