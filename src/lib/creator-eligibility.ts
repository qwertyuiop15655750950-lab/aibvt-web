import { Prisma } from "@prisma/client";

const signedCreatorWhere = {
  status: "active",
  memberType: "creator",
  verification: { is: { status: "approved", memberType: "creator" } },
  creatorContracts: { some: { status: "SIGNED", application: { status: "approved" } } },
} satisfies Prisma.UserWhereInput;

// 不把无账号归属的历史公开榜单当成新入驻达人。
export const publicInfluencerWhere = {
  status: "published",
  amateur: false,
  OR: [{ userId: null }, { user: { is: signedCreatorWhere } }],
} satisfies Prisma.InfluencerWhereInput;

export const SIGNED_CREATOR_REQUIRED = "请先完成达人入驻并签署协议，再报名招募";

export async function lockCreator(tx: Prisma.TransactionClient, userId: string) {
  await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
}

// 已有接单入口及将来的定向邀约应以收件人的数据库状态为准。
export async function canTakeCreatorWork(tx: Prisma.TransactionClient, userId: string) {
  return !!(await tx.user.findFirst({ where: { id: userId, ...signedCreatorWhere }, select: { id: true } }));
}
