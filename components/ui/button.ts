const BASE =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50";

const VARIANT = {
  primary: "bg-olive text-cornsilk hover:bg-forest",
  secondary: "border border-forest/25 text-forest hover:bg-olive/10",
  quiet: "text-olive hover:bg-olive/10",
} as const;

export type ButtonVariant = keyof typeof VARIANT;

/** Works for both <button> and <Link>. */
export function buttonClass(variant: ButtonVariant = "primary"): string {
  return `${BASE} ${VARIANT[variant]}`;
}
