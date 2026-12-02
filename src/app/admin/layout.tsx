import StitchShell from "./stitch-shell";
import "./admin.css";
import "./stitch-tokens.css";
import "./stitch-shell.css";
import { requireRole, signOut } from "@/lib/auth";
import { pageMeta } from "@/lib/seo";
export const metadata = {
  ...pageMeta({
    title: "后台管理",
    description: "红薯商书院后台管理。",
    path: "/admin",
  }),
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole("admin");
  async function logout() {
    "use server";
    await signOut({ redirectTo: "/auth/signin" });
  }
  return (
    <StitchShell
      logout={
        <form action={logout}>
          <button className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded border border-outline-variant text-on-surface-variant font-label text-label-md">
            <span className="material-symbols-outlined text-body-lg" aria-hidden="true">
              logout
            </span>
            退出
          </button>
        </form>
      }
    >
      {children}
    </StitchShell>
  );
}
