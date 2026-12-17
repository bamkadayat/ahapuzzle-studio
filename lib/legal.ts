/**
 * Shown on the public legal pages. Use an inbox that someone reads: people
 * send data deletion requests to it.
 */
export const CONTACT_EMAIL = "bamkadayat@gmail.com";

export const OPERATOR = "AhaPuzzle, based in Norway";

/** Update this whenever the text of any legal page changes. */
export const LEGAL_UPDATED = "December 17, 2026";

export const LEGAL_PAGES = [
  { href: "/privacy", label: "Privacy" },
  { href: "/data-deletion", label: "Data deletion" },
  { href: "/terms", label: "Terms" },
] as const;
