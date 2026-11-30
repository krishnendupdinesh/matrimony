// app/admin/layout.tsx (server component, so it can set metadata)
import type { Metadata } from "next";
import AdminShell from "./AdminShell";
import "../styles/dashboard.css";
import "./admin.css";

// Admin section: behind login and loads live data, so skip the
// instant navigation validation across all /admin/* routes.
export const instant = false;

export const metadata: Metadata = {
  title: "Manasammatham Admin",
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="dash-page">
      <AdminShell>{children}</AdminShell>
    </div>
  );
}
