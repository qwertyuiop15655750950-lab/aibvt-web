// 三端账号合并（微信一键登录）。
// 优先按 phone 查 User：存在则绑定 wechatOpenId/wechatUnionId；否则按 wechatOpenId 查；都没有则新建。
import type { Prisma, User } from "@prisma/client";
import { db } from "./db";
import { redactIdCards } from "./crypto-id";

export class WechatAccountConflict extends Error {}

async function lockPhoneAccount(tx: Prisma.TransactionClient, phone: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"account-phone:" + phone}, 0))`;
}

export function smsAccount(phone: string) {
  return db.$transaction(async (tx) => {
    await lockPhoneAccount(tx, phone);
    return tx.user.upsert({
      where: { phone },
      create: { phone, nickname: `用户${phone.slice(-4)}`, role: "member", memberType: "student" },
      update: {},
    });
  });
}

export function sessionUser({ id, nickname, phone, avatarUrl, role }: User) {
  return { id, nickname: redactIdCards(nickname), phone, avatarUrl, role };
}

export async function mergeWechatAccount(args: {
  openid: string;
  unionid: string | null;
  phone: string;
}): Promise<User> {
  return db.$transaction(async (tx) => {
    await lockPhoneAccount(tx, args.phone);
    const byPhone = await tx.user.findUnique({ where: { phone: args.phone } });
    if (byPhone) {
      if (
        (byPhone.wechatOpenId && byPhone.wechatOpenId !== args.openid) ||
        (args.unionid && byPhone.wechatUnionId && byPhone.wechatUnionId !== args.unionid)
      ) {
        throw new WechatAccountConflict("该手机号已绑定其他微信账号");
      }
      if (byPhone.status !== "active") return byPhone;
      // 绑定凭据不写昵称/头像；已编辑的资料始终以数据库为准。
      return tx.user.update({
        where: { id: byPhone.id },
        data: {
          wechatOpenId: args.openid,
          wechatUnionId: args.unionid ?? byPhone.wechatUnionId,
          memberType: byPhone.memberType ?? "student",
        },
      });
    }
    const byOpenId = await tx.user.findUnique({ where: { wechatOpenId: args.openid } });
    if (byOpenId) {
      if (byOpenId.phone && byOpenId.phone !== args.phone) {
        throw new WechatAccountConflict("该微信已绑定其他手机号");
      }
      if (args.unionid && byOpenId.wechatUnionId && byOpenId.wechatUnionId !== args.unionid) {
        throw new WechatAccountConflict("微信账号绑定冲突");
      }
      if (byOpenId.status !== "active") return byOpenId;
      return tx.user.update({
        where: { id: byOpenId.id },
        data: {
          phone: args.phone,
          wechatUnionId: args.unionid ?? byOpenId.wechatUnionId,
          memberType: byOpenId.memberType ?? "student",
        },
      });
    }
    return tx.user.create({
      data: {
        wechatOpenId: args.openid,
        wechatUnionId: args.unionid,
        phone: args.phone,
        nickname: `用户${args.phone.slice(-4)}`,
        role: "member",
        memberType: "student",
      },
    });
  });
}
