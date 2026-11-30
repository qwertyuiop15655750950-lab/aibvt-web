import { pageMeta } from "@/lib/seo";

export const metadata = pageMeta({
  title: "注册",
  description: "注册红薯商书院账号：浏览不用注册，互动（申请、报名）才需要账号。",
  path: "/auth/signup",
});

export default function SignUpLayout({ children }: { children: React.ReactNode }) {
  return children;
}
