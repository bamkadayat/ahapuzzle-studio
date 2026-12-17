import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { LoginArt } from "@/components/auth/login-art";
import { LoginForm } from "@/components/auth/login-form";
import { LogoMark } from "@/components/shell/logo";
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
    <main className="relative isolate grid min-h-dvh place-items-center overflow-hidden px-4 py-12 sm:px-8">
      <svg aria-hidden viewBox="0 0 450 250" className="absolute top-0 right-0 -z-10 w-1/3 fill-olive">
        <path d="M0 0c90 110 190 105 270 120 90 17 140 60 180 130V0z" />
      </svg>
      <svg aria-hidden viewBox="0 0 380 205" className="absolute bottom-0 left-0 -z-10 w-1/4 fill-olive">
        <path d="M0 0c60 40 110 110 200 145 70 27 130 40 180 60H0z" />
      </svg>
      <svg aria-hidden viewBox="0 0 405 200" className="absolute right-0 bottom-0 -z-10 w-1/4 fill-clay">
        <path d="M405 0c-60 75-110 100-215 120C100 137 50 160 0 200h405z" />
      </svg>
      <div className="grid w-full max-w-6xl items-center gap-10 lg:grid-cols-2">
        <div className="text-center">
          <LogoMark className="mb-2 size-20" />
          <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-4xl font-extrabold tracking-tight sm:text-5xl">
            <span>
              Aha<span className="text-copper">Puzzle</span>
            </span>
            <span className="rounded-full bg-olive px-5 pt-1 pb-1.5 text-3xl font-bold text-cornsilk sm:text-4xl">Studio</span>
          </p>
          <p className="mt-3 text-xl font-semibold">Think • Solve • Have Fun!</p>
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
