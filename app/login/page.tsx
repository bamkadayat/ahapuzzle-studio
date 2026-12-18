import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginArt } from "@/components/auth/login-art";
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
      <div className="grid w-full max-w-6xl items-center gap-10 lg:grid-cols-2">
        <div className="text-center">
          <FullLogo className="mx-auto h-auto w-56 sm:w-72" />
          <p className="mt-4">
            <span className="rounded-full bg-olive px-5 pt-1 pb-1.5 text-2xl font-bold text-cornsilk sm:text-3xl">Studio</span>
          </p>
          <LoginArt className="mx-auto mt-8 hidden w-full max-w-sm lg:block" />
        </div>
        <section className="mx-auto w-full max-w-xl rounded-3xl border bg-cornsilk p-6 sm:p-12">
          <h1 className="text-center text-3xl font-extrabold tracking-tight sm:text-4xl">Welcome back</h1>
          <p className="mt-2 text-center text-lg">Sign in to your AhaPuzzle Studio</p>
          <LoginForm />
          <Suspense>
            <SkipIfSignedIn />
          </Suspense>
        </section>
      </div>
    </main>
  );
}
