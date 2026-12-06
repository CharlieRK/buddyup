import { Suspense } from "react";
import { TopNav } from "@/components/layout/TopNav";
import { ToastProvider } from "@/components/ui/Toast";

// Signed-in shell: TopNav (#46) and the toast provider.
// The provider lives here so a toast survives the redirect after a mutation.
// Pages in this group read the session at request time (requirePageUser), which Cache Components
// requires to sit behind Suspense.
export default function MainLayout({ children }: LayoutProps<"/">) {
  return (
    <ToastProvider>
      <TopNav />
      <Suspense fallback={null}>{children}</Suspense>
    </ToastProvider>
  );
}
