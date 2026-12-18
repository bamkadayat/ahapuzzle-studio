import { StudioShell } from "@/components/shell/studio-shell";

export default function StudioLayout({ children }: LayoutProps<"/">) {
  return <StudioShell>{children}</StudioShell>;
}
