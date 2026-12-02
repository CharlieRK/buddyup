import { Suspense } from "react";
import { ToastProvider } from "@/components/ui/Toast";

// Signed-in shell. Only the toast provider for now: TopNav has no issue yet.
// The provider lives here so a toast survives the redirect after a mutation.
// Pages in this group read the session at request time (requirePageUser), which Cache Components
// requires to sit behind Suspense.
export default function MainLayout({ children }: LayoutProps<"/">) {
  return (
    <ToastProvider>
      <Suspense fallback={null}>{children}</Suspense>
    </ToastProvider>
  );
}
