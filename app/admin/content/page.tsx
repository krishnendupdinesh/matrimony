// app/admin/content/page.tsx — Server Component wrapper for /admin/content.
import { Suspense } from "react";
import ContentClient from "./ContentClient";

// Admin page: behind login and loads live data, so skip the
// instant navigation validation.
export const instant = false;

export default function AdminContentPage() {
  // Wrap the client component in Suspense so the admin shell renders immediately.
  return (
    <Suspense fallback={<p className="muted empty">Loading…</p>}>
      <ContentClient />
    </Suspense>
  );
}
