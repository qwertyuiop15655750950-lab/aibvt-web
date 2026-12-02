import { pngBytes } from "./fixtures/png";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { db } from "../src/lib/db";
import { signJwt } from "../src/lib/auth-context";
import { decryptIdCard } from "../src/lib/crypto-id";
import { GET as me } from "../src/app/api/v1/me/route";
import { POST as upload } from "../src/app/api/v1/verification/files/route";
import { POST as verify } from "../src/app/api/v1/verification/route";
import { POST as apply } from "../src/app/api/v1/applications/route";

const tag = `api-business-${Date.now()}-${Math.random().toString(36).slice(2)}`;
const idCard = `12345${Date.now()}`;
const temp = mkdtempSync(join(tmpdir(), "aibvt-api-"));
let userId: string;
let token: string;
const headers = () => ({ authorization: `Bearer ${token}`, "content-type": "application/json" });
const jsonReq = (url: string, body: unknown) =>
  new Request(url, { method: "POST", headers: headers(), body: JSON.stringify(body) });

beforeAll(async () => {
  vi.stubEnv("NEXTAUTH_SECRET", "test-secret-only");
  vi.stubEnv("UPLOAD_DIR", temp);
  userId = (await db.user.create({ data: { email: `${tag}@test.local` } })).id;
  token = signJwt({ sub: userId }, "test-secret-only");
});
afterAll(async () => {
  await db.application.deleteMany({ where: { userId } });
  await db.verification.deleteMany({ where: { userId } });
  await db.user.deleteMany({ where: { id: userId } });
  rmSync(temp, { recursive: true, force: true });
  vi.unstubAllEnvs();
  await db.$disconnect();
});

test("本人证件上传及实名加密，拒绝跨用户路径", async () => {
  const paths: Record<string, string> = {};
  for (const field of ["studentCard", "idFront"]) {
    const form = new FormData();
    form.set("field", field);
    form.set("file", new File([pngBytes], "x.png", { type: "image/png" }));
    const response = await upload(
      new Request("http://localhost/upload", {
        method: "POST",
        headers: { authorization: `Bearer ${token}` },
        body: form,
      }),
    );
    expect(response.status).toBe(200);
    paths[field] = (await response.json()).data.path;
  }
  const body = {
    memberType: "creator",
    realName: "测试",
    phone: "13800000000",
    idCardNo: idCard,
    school: "大学",
    studentId: tag,
    files: paths,
  };
  const missingSchool = await verify(
    jsonReq("http://localhost/verification", { ...body, school: "" }),
  );
  expect(missingSchool.status).toBe(400);
  const bad = await verify(
    jsonReq("http://localhost/verification", {
      ...body,
      files: { ...paths, idFront: "verification/other/idFront-1.png" },
    }),
  );
  expect(bad.status).toBe(400);
  const result = await verify(jsonReq("http://localhost/verification", body));
  expect(result.status).toBe(200);
  const row = await db.verification.findUniqueOrThrow({ where: { userId } });
  expect(row.idCardNo).not.toBe(body.idCardNo);
  expect(decryptIdCard(row.idCardNo)).toBe(body.idCardNo);
});

test("报名绑定当前用户且个人中心不返回身份证号", async () => {
  const res = await apply(
    jsonReq("http://localhost/applications", {
      city: "无锡",
      track: "meiye",
      tags: ["note"],
      contact: "13800000000",
    }),
  );
  expect(res.status).toBe(200);
  const result = await me(new Request("http://localhost/me", { headers: headers() }));
  const body = await result.json();
  expect(body.data.id).toBe(userId);
  expect(body.data.applications).toHaveLength(1);
  expect(body.data.verification.school).toBe("大学");
  expect(JSON.stringify(body)).not.toContain("idCardNo");
  expect(JSON.stringify(body)).not.toContain(idCard);
  expect((await db.application.findFirstOrThrow({ where: { userId } })).recruitId).toBeNull();
});

test("无效 Bearer 不可访问个人中心", async () => {
  const result = await me(
    new Request("http://localhost/me", { headers: { authorization: "Bearer invalid" } }),
  );
  expect(result.status).toBe(401);
});

test("未登录用户不能提交实名、上传证件或报名", async () => {
  const auth = { authorization: "Bearer invalid", "content-type": "application/json" };
  for (const handler of [verify, apply, upload]) {
    const response = await handler(
      new Request("http://localhost/test", { method: "POST", headers: auth, body: "{}" }),
    );
    expect(response.status).toBe(401);
  }
});

test("非法报名参数被拒绝且不新增记录", async () => {
  const before = await db.application.count({ where: { userId } });
  const res = await apply(
    jsonReq("http://localhost/applications", {
      city: "无锡",
      track: "invalid",
      tags: ["note"],
      contact: "test",
    }),
  );
  expect(res.status).toBe(400);
  expect(await db.application.count({ where: { userId } })).toBe(before);
});

test("其他用户不得重复提交同一身份证", async () => {
  const other = await db.user.create({ data: { email: `other-${tag}@test.local` } });
  const otherToken = signJwt({ sub: other.id }, "test-secret-only");
  try {
    const files: Record<string, string> = {};
    for (const field of ["studentCard", "idFront"]) {
      const form = new FormData();
      form.set("field", field);
      form.set("file", new File([pngBytes], "x.png", { type: "image/png" }));
      const res = await upload(
        new Request("http://localhost/upload", {
          method: "POST",
          headers: { authorization: `Bearer ${otherToken}` },
          body: form,
        }),
      );
      files[field] = (await res.json()).data.path;
    }
    const response = await verify(
      new Request("http://localhost/verification", {
        method: "POST",
        headers: { authorization: `Bearer ${otherToken}`, "content-type": "application/json" },
        body: JSON.stringify({
          memberType: "creator",
          realName: "测试",
          phone: "13800000000",
          idCardNo: idCard,
          school: "大学",
          studentId: tag,
          files,
        }),
      }),
    );
    expect(response.status).toBe(400);
    expect(await db.verification.findUnique({ where: { userId: other.id } })).toBeNull();
  } finally {
    await db.verification.deleteMany({ where: { userId: other.id } });
    await db.user.delete({ where: { id: other.id } });
  }
});

test("停用账号不能提交报名", async () => {
  await db.user.update({ where: { id: userId }, data: { status: "suspended" } });
  try {
    const res = await apply(
      jsonReq("http://localhost/applications", {
        city: "无锡",
        track: "meiye",
        tags: ["note"],
        contact: "test",
      }),
    );
    expect(res.status).toBe(401);
  } finally {
    await db.user.update({ where: { id: userId }, data: { status: "active" } });
  }
});
