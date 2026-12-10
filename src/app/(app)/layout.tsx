import { AppShell } from "@/components/layout/app-shell";

/** App pages: sidebar, header and the first-visit welcome gate. */
export default function AppLayout({ children }: LayoutProps<"/">) {
  return <AppShell>{children}</AppShell>;
}
