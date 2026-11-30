import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "登录",
  description: "登录红薯商书院账号。",
  path: "/auth/signin",
});

export default function SignInLayout({ children }: { children: React.ReactNode }) {
  return children;
}
