import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const configured = require("../miniprogram/utils/config.js").baseURL;
const base = (process.env.AIBVT_MINI_API_BASE || configured).replace(/\/$/, "") + "/api/v1";

const checks = [
  ...["home", "announcements", "courses", "hot-notes", "influencers", "recruits", "jobs"].map(
    (path) => ({ method: "GET", path, status: 200, code: 0 }),
  ),
  ...["announcements", "courses", "influencers", "recruits", "jobs"].map((path) => ({
    method: "GET",
    path: path + "/mini-smoke-missing",
    status: 404,
    code: 40400,
  })),
  ...["courses/mini-smoke-missing/learning", "messages"].flatMap((path) => [
    { method: "GET", path, status: 401, code: 40100 },
    { method: "PATCH", path, body: {}, status: 401, code: 40100 },
  ]),
  { method: "POST", path: "auth/wechat/mini-login", body: {}, status: 400 },
  { method: "GET", path: "me", status: 401 },
  { method: "POST", path: "applications", body: {}, status: 401 },
  { method: "POST", path: "verification", body: {}, status: 401 },
  { method: "GET", path: "contracts", status: 401 },
  { method: "POST", path: "contracts", body: {}, status: 401 },
  { method: "GET", path: "admin/creator-contracts", status: 403 },
  ...[
    "teacher/courses",
    "teacher/videos",
    "merchant/jobs",
    "agent/workbench",
    "agent/verifications",
    "admin/reviews",
  ].map((path) => ({ method: "GET", path, status: 403, code: 40300 })),
  ...["teacher/courses", "teacher/videos", "merchant/jobs"].map((path) => ({
    method: "POST",
    path,
    body: {},
    status: 403,
    code: 40300,
  })),
  ...["agent/verifications", "admin/reviews"].map((path) => ({
    method: "PATCH",
    path,
    body: {},
    status: 403,
    code: 40300,
  })),
  { method: "POST", path: "merchant/recruits", body: {}, status: 401, code: 40100 },
  { method: "PATCH", path: "user/profile", body: {}, status: 401 },
];

let failed = 0;
for (const check of checks) {
  try {
    const response = await fetch(`${base}/${check.path}`, {
      method: check.method,
      headers: check.body ? { "content-type": "application/json" } : undefined,
      body: check.body ? JSON.stringify(check.body) : undefined,
      redirect: "manual",
      signal: AbortSignal.timeout(10_000),
    });
    const payload = await response.json().catch(() => null);
    const ok =
      response.status === check.status &&
      (check.code === undefined || payload?.code === check.code) &&
      /\bno-store\b/.test(response.headers.get("cache-control") || "");
    if (!ok) failed += 1;
    console.log(
      `${ok ? "PASS" : "FAIL"} ${check.method.padEnd(5)} ${check.path.padEnd(28)} HTTP ${response.status}${payload?.code !== undefined ? ` code=${payload.code}` : ""}`,
    );
  } catch (error) {
    failed += 1;
    console.log(
      `FAIL ${check.method.padEnd(5)} ${check.path.padEnd(28)} ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

if (failed) {
  console.error(`\n${failed} 个小程序接口检查失败：${base}`);
  process.exit(1);
}
console.log(`\n全部接口可达：${base}`);
