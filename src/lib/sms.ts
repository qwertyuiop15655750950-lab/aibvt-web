// 短信验证码服务层（PG 表存储，线上 128MB 内存不装 Redis）。
// 防刷：同号 60s 内限 1 次、同号自然日限 5 次、同 IP 1 小时限 10 次；验证码 5 分钟有效。
import { createHmac, randomInt, randomUUID } from "node:crypto";
import { db } from "./db";
import type { Prisma } from "@prisma/client";

export type SmsSendResult = {
  ok: boolean;
  error?: string;
  testMode?: boolean;
  status?: number; // 失败时的建议 HTTP 状态：400 参数错 / 429 超限
};

const CODE_TTL_MS = 5 * 60 * 1000;
const RESEND_WINDOW_MS = 60 * 1000;
const DAILY_LIMIT = 5;
const IP_HOURLY_LIMIT = 10;
const IP_WINDOW_MS = 60 * 60 * 1000;

// 每日限额按北京时间（Asia/Shanghai，UTC+8、无夏令时）计，
// 避免服务器运行在 UTC 等其它时区时“自然日”边界错位（最多 8 小时偏差）。
const CN_TZ_OFFSET_MS = 8 * 60 * 60 * 1000;

function startOfDay(): Date {
  const shifted = new Date(Date.now() + CN_TZ_OFFSET_MS);
  return new Date(
    Date.UTC(shifted.getUTCFullYear(), shifted.getUTCMonth(), shifted.getUTCDate()) -
      CN_TZ_OFFSET_MS,
  );
}

export async function sendSmsCode(
  phone: string,
  ip: string | null,
  purpose = "login",
): Promise<SmsSendResult> {
  if (!/^1\d{10}$/.test(phone)) return { ok: false, error: "手机号格式不正确", status: 400 };
  const testMode = process.env.NODE_ENV === "development" || process.env.NODE_ENV === "test";
  const config = [
    process.env.ALIYUN_ACCESS_KEY_ID,
    process.env.ALIYUN_ACCESS_KEY_SECRET,
    process.env.ALIYUN_SMS_SIGN_NAME,
    process.env.ALIYUN_SMS_TEMPLATE_CODE,
  ];
  if (!testMode && config.some((value) => !value?.trim())) throw new Error("短信服务未配置");
  const code = String(randomInt(0, 1000000)).padStart(6, "0");
  const result = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"sms-phone:" + phone}, 0))`;
    if (ip)
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"sms-ip:" + ip}, 0))`;
    const now = new Date();
    const recent = await tx.smsCode.findFirst({
      where: { phone, createdAt: { gte: new Date(now.getTime() - RESEND_WINDOW_MS) } },
      select: { id: true },
    });
    if (recent) return { error: "发送过于频繁，请 60 秒后再试" };
    const todayCount = await tx.smsCode.count({
      where: { phone, createdAt: { gte: startOfDay() } },
    });
    if (todayCount >= DAILY_LIMIT) return { error: "今日发送次数已达上限" };
    if (ip) {
      const ipCount = await tx.smsCode.count({
        where: { ip, createdAt: { gte: new Date(now.getTime() - IP_WINDOW_MS) } },
      });
      if (ipCount >= IP_HOURLY_LIMIT) return { error: "操作过于频繁，请稍后再试" };
    }
    return tx.smsCode.create({
      data: { phone, code, purpose, ip, expiresAt: new Date(now.getTime() + CODE_TTL_MS) },
      select: { id: true },
    });
  });
  if ("error" in result) return { ok: false, error: result.error, status: 429 };
  if (!testMode) {
    try {
      await dispatchSms(phone, code);
    } catch (error) {
      await db.smsCode.delete({ where: { id: result.id } });
      throw error;
    }
  }
  return { ok: true, testMode };
}

export async function verifySmsCode(
  phone: string,
  code: string,
  purpose = "login",
  tx: Prisma.TransactionClient = db,
): Promise<{ ok: boolean; error?: string }> {
  const row = await tx.smsCode.findFirst({
    where: { phone, purpose },
    orderBy: { createdAt: "desc" },
  });
  if (!row || row.used) return { ok: false, error: "验证码不存在或已使用" };
  if (row.expiresAt.getTime() < Date.now()) return { ok: false, error: "验证码已过期" };
  const matches = row.code === code;
  const { count } = await tx.smsCode.updateMany({
    where: { id: row.id, used: false, attempts: { lt: 5 }, expiresAt: { gt: new Date() } },
    data: { used: matches, attempts: { increment: 1 } },
  });
  if (!count) return { ok: false, error: "验证码已失效，请重新获取" };
  return matches ? { ok: true } : { ok: false, error: "验证码错误" };
}

async function dispatchSms(phone: string, code: string): Promise<void> {
  const encode = (s: string) =>
    encodeURIComponent(s).replace(
      /[!'()*]/g,
      (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
    );
  const params: Record<string, string> = {
    AccessKeyId: process.env.ALIYUN_ACCESS_KEY_ID!,
    Action: "SendSms",
    Format: "JSON",
    PhoneNumbers: phone,
    SignName: process.env.ALIYUN_SMS_SIGN_NAME!,
    SignatureMethod: "HMAC-SHA1",
    SignatureNonce: randomUUID(),
    SignatureVersion: "1.0",
    TemplateCode: process.env.ALIYUN_SMS_TEMPLATE_CODE!,
    TemplateParam: JSON.stringify({ code }),
    Timestamp: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    Version: "2017-05-25",
  };
  const query = Object.keys(params)
    .sort()
    .map((key) => `${encode(key)}=${encode(params[key])}`)
    .join("&");
  const signature = createHmac("sha1", `${process.env.ALIYUN_ACCESS_KEY_SECRET}&`)
    .update(`POST&%2F&${encode(query)}`)
    .digest("base64");
  const response = await fetch("https://dysmsapi.aliyuncs.com/", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: `${query}&Signature=${encode(signature)}`,
    signal: AbortSignal.timeout(10000),
  });
  const result = (await response.json()) as { Code?: string };
  if (!response.ok || result.Code !== "OK") throw new Error("短信发送失败");
}
