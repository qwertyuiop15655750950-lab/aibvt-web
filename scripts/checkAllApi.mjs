import { mkdirSync, writeFileSync } from "node:fs";
import { apiOrigin as base } from "./api-check-config.mjs";
const checks = [
  ["GET", "/api/health", 200],
  ["GET", "/api/me/merchant-nav", 200],
  ...["home", "announcements", "courses", "hot-notes", "influencers", "jobs", "recruits"].map(
    (p) => ["GET", "/api/v1/" + p, 200],
  ),
  ...["announcements", "courses"].map((p) => [
    "GET",
    "/api/v1/" + p + "/connectivity-test-not-found",
    404,
  ]),
  ...["me", "admin/dashboard", "admin/videos/12345678-1234-1234-1234-123456789abc"].map((p) => [
    "GET",
    "/api/v1/" + p,
    401,
  ]),
  ["GET", "/api/admin/verification-file", 401],
  ...[
    "applications",
    "merchant/recruits",
    "user/avatar",
    "verification",
    "verification/files",
    "admin/videos",
  ].map((p) => ["POST", "/api/v1/" + p, 401]),
  ["POST", "/api/v1/teacher/videos", 403],
  ["PATCH", "/api/v1/user/profile", 401],
  ["PATCH", "/api/v1/agent/verifications", 403],
  ["GET", "/api/v1/agent/verifications", 403],
  ...["auth/login/sms", "auth/sms/send", "auth/wechat/mini-login"].map((p) => [
    "POST",
    "/api/v1/" + p,
    400,
  ]),
  ["POST", "/api/v1/admin/videos", 401, { Origin: base }],
  ["POST", "/api/v1/admin/videos", 403, { Origin: "https://cross-site.invalid" }],
  ["GET", "/api/auth/session", 200],
  ["GET", "/api/auth/providers", 200],
  ["GET", "/api/auth/csrf", 200],
];
const results = [];
for (const [method, path, expected, extraHeaders] of checks) {
  try {
    const r = await fetch(base + path, {
      method,
      headers: {
        ...(method === "GET" ? {} : { "Content-Type": "application/json" }),
        ...extraHeaders,
      },
      body: method === "GET" ? undefined : "{}",
      redirect: "manual",
      signal: AbortSignal.timeout(20000),
    });
    const body = await r.text();
    let json;
    try {
      json = JSON.parse(body);
    } catch {}
    const pass =
      r.status === expected &&
      (path.startsWith("/api/v1/") && !path.startsWith("/api/v1/admin/videos/")
        ? json !== undefined && (expected !== 200 || json.code === 0)
        : true);
    results.push({
      method,
      path,
      expected,
      status: r.status,
      json: json !== undefined,
      code: json?.code,
      pass,
    });
  } catch (e) {
    results.push({ method, path, expected, pass: false, error: e.message });
  }
  console.log(JSON.stringify(results.at(-1)));
}
mkdirSync(".tmp", { recursive: true });
writeFileSync(
  ".tmp/api-connectivity-results.json",
  JSON.stringify({ base, time: new Date().toISOString(), results }, null, 2),
);
console.log(
  "TOTAL",
  results.length,
  "PASS",
  results.filter((x) => x.pass).length,
  "FAIL",
  results.filter((x) => !x.pass).length,
);

if (results.some((x) => !x.pass)) process.exitCode = 1;
