import type { ReactNode } from "react";
import { CONTACT_EMAIL, LEGAL_UPDATED } from "@/lib/legal";

export function LegalPage({ title, intro, children }: { title: string; intro: ReactNode; children: ReactNode }) {
  return (
    <article>
      <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">{title}</h1>
      <p className="mt-2 text-sm">Last updated {LEGAL_UPDATED}</p>
      <p className="mt-5 text-lg leading-relaxed">{intro}</p>
      {children}
    </article>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10 space-y-3 leading-relaxed [&_li]:pl-1 [&_ol]:list-decimal [&_ol]:space-y-2 [&_ol]:pl-6 [&_ul]:list-disc [&_ul]:space-y-2 [&_ul]:pl-6">
      <h2 className="text-xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

export const linkClass = "font-semibold text-olive underline underline-offset-2 hover:text-forest";

export function ContactEmail() {
  return (
    <a href={`mailto:${CONTACT_EMAIL}`} className={`${linkClass} wrap-anywhere`}>
      {CONTACT_EMAIL}
    </a>
  );
}
