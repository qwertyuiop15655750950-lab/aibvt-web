import { afterAll, describe, expect, test } from "vitest";
import { db } from "../src/lib/db";
import { mergeWechatAccount } from "../src/lib/account";
import { exchangeLoginCode, exchangePhoneCode, getWechatAccessToken } from "../src/lib/wechat";

const TAG = `wx-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });

describe("微信服务端调用层（mock fetcher）", () => {
  const prevAppid = process.env.WECHAT_APPID;
  const prevSecret = process.env.WECHAT_SECRET;
  afterAll(() => {
    if (prevAppid === undefined) delete process.env.WECHAT_APPID; else process.env.WECHAT_APPID = prevAppid;
    if (prevSecret === undefined) delete process.env.WECHAT_SECRET; else process.env.WECHAT_SECRET = prevSecret;
  });

  test("exchangeLoginCode 换取 openid/unionid", async () => {
    process.env.WECHAT_APPID = "appid";
    process.env.WECHAT_SECRET = "secret";
    const fetcher = async (url: string) => jsonResponse({ openid: "open_1", unionid: "union_1", session_key: "sk" });
    const s = await exchangeLoginCode("code", fetcher);
    expect(s.openid).toBe("open_1");
    expect(s.unionid).toBe("union_1");
  });

  test("exchangeLoginCode 错误码抛错", async () => {
    process.env.WECHAT_APPID = "appid";
    process.env.WECHAT_SECRET = "secret";
    const fetcher = async () => jsonResponse({ errcode: 40029, errmsg: "invalid code" });
    await expect(exchangeLoginCode("bad", fetcher)).rejects.toThrow("invalid code");
  });

  test("exchangePhoneCode 换取手机号", async () => {
    const fetcher = async (_url: string, _init?: RequestInit) =>
      jsonResponse({ phone_info: { purePhoneNumber: "13800000000" } });
    const p = await exchangePhoneCode("phoneCode", "token", fetcher);
    expect(p.purePhoneNumber).toBe("13800000000");
  });

  test("getWechatAccessToken 在有效期内复用缓存，不重复请求微信", async () => {
    process.env.WECHAT_APPID = "appid";
    process.env.WECHAT_SECRET = "secret";
    let calls = 0;
    const fetcher = async () => {
      calls += 1;
      return jsonResponse({ access_token: `tok-${calls}`, expires_in: 7200 });
    };
    const first = await getWechatAccessToken(fetcher);
    const second = await getWechatAccessToken(fetcher);
    expect(first).toBe("tok-1");
    expect(second).toBe("tok-1");
    expect(calls).toBe(1);
  });
});

describe.skipIf(process.env.AIBVT_DATABASE_TESTS !== "1")("mergeWechatAccount 账号合并", () => {
  const phone1 = `138${String(10000000 + Math.floor(Math.random() * 89999999))}`;
  const phone2 = `139${String(10000000 + Math.floor(Math.random() * 89999999))}`;

  afterAll(async () => {
    await db.user.deleteMany({ where: { phone: { in: [phone1, phone2] } } });
    await db.$disconnect();
  });

  test("按 phone 绑定 openid 到已有账号", async () => {
    const existing = await db.user.create({ data: { phone: phone1, nickname: "已有", role: "member" } });
    const merged = await mergeWechatAccount({ openid: "open_a", unionid: "union_a", phone: phone1 });
    expect(merged.id).toBe(existing.id);
    expect(merged.wechatOpenId).toBe("open_a");
    expect(merged.wechatUnionId).toBe("union_a");
  });

  test("无 phone 无 openid 时新建账号", async () => {
    const created = await mergeWechatAccount({ openid: "open_new", unionid: null, phone: phone2 });
    expect(created.wechatOpenId).toBe("open_new");
    expect(created.phone).toBe(phone2);
    expect(created.role).toBe("member");
  });

  test("openid 已绑其他手机号 → 冲突报错", async () => {
    await expect(mergeWechatAccount({ openid: "open_new", unionid: null, phone: phone1 })).rejects.toThrow("已绑定其他微信账号");
  });
});
