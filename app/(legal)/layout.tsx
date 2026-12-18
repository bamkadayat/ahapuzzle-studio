import { PublicShell } from "@/components/shell/public-shell";

/** Public pages. Nothing here may read private data. */
export default function LegalLayout({ children }: LayoutProps<"/">) {
  return <PublicShell>{children}</PublicShell>;
}
