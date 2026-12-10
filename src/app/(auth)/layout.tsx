import { OceanBackdrop } from "@/components/entry/ocean";

/** Sign-in pages: full screen over the animated ocean, no app chrome. */
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative min-h-dvh overflow-x-hidden">
      <OceanBackdrop />
      <div className="relative z-10">{children}</div>
    </div>
  );
}
