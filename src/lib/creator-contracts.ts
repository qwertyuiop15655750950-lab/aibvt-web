import { isIP } from "node:net";
import type { CreatorContract, Prisma } from "@prisma/client";
import { db } from "./db";
import { maskStoredIdCard, redactIdCards } from "./crypto-id";
import { CONTRACT_CONTENT, CONTRACT_VERSION } from "./creator-contract-template";
import { lockCreator } from "./creator-eligibility";
import { removeSignature, storeSignature } from "./contract-signature";
import { verifySmsCode } from "./sms";

const identityWhere = { status: "approved", memberType: "creator" } as const;

export async function approvedCreatorIdentity(tx: Prisma.TransactionClient, userId: string) {
  return tx.verification.findFirst({
    where: { userId, ...identityWhere, user: { status: "active", memberType: "creator" } },
    select: { realName: true, idCardNo: true, phone: true },
  });
}

export function contractIdentity(identity: { realName: string; idCardNo: string }) {
  return {
    realName: redactIdCards(identity.realName),
    maskedIdCard: maskStoredIdCard(identity.idCardNo),
  };
}

export function createPendingContract(
  tx: Prisma.TransactionClient,
  userId: string,
  applicationId: string,
  identity: { realName: string; idCardNo: string },
) {
  return tx.creatorContract.create({
    data: {
      userId,
      applicationId,
      templateVersion: CONTRACT_VERSION,
      contentSnapshot: CONTRACT_CONTENT,
      ...contractIdentity(identity),
    },
  });
}

export function contractView(row: CreatorContract) {
  return {
    id: row.id,
    templateVersion: row.templateVersion,
    contentSnapshot: row.contentSnapshot,
    realName: redactIdCards(row.realName),
    maskedIdCard: maskStoredIdCard(row.maskedIdCard),
    status: row.status,
    signedAt: row.signedAt,
    fileHash: row.fileHash,
    signatureUrl: row.signatureUrl ? `/api/v1/contracts/${row.id}/signature` : null,
  };
}

export async function getAdminContract(id: string) {
  const row = await db.creatorContract.findUnique({
    where: { id },
    include: { application: { select: { accountName: true } } },
  });
  return (
    row && {
      ...contractView(row),
      accountName: redactIdCards(row.application.accountName),
      clientMeta: row.clientMeta,
    }
  );
}

export async function listAdminContracts(query?: string) {
  const search = typeof query === "string" ? query.trim().slice(0, 100) : "";
  const rows = await db.creatorContract.findMany({
    where: search
      ? {
          OR: [
            { realName: { contains: search, mode: "insensitive" } },
            { application: { accountName: { contains: search, mode: "insensitive" } } },
            { userId: search },
          ],
        }
      : {},
    select: {
      id: true,
      realName: true,
      status: true,
      signedAt: true,
      templateVersion: true,
      application: { select: { accountName: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 50,
  });
  return rows.map(({ application, ...row }) => ({
    ...row,
    realName: redactIdCards(row.realName),
    accountName: redactIdCards(application.accountName),
  }));
}

export const contractSmsPurpose = (id: string) => `creator-contract:${id}`;
export function contractClientMeta(req: Request) {
  const ip = (
    req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",").at(-1)
  )?.trim();
  return {
    ip: ip && isIP(ip) ? ip : null,
    ua: redactIdCards(req.headers.get("user-agent")?.slice(0, 512) ?? null),
  };
}

export async function pendingContract(
  tx: Prisma.TransactionClient,
  userId: string,
  id: string,
  version: string,
) {
  const contract = await tx.creatorContract.findFirst({
    where: {
      id,
      userId,
      status: "PENDING",
      templateVersion: version,
      application: { status: "approved", userId },
    },
  });
  const identity = contract && (await approvedCreatorIdentity(tx, userId));
  if (!contract || !identity || !/^1\d{10}$/.test(identity.phone)) return null;
  const snapshot = contractIdentity(identity);
  return snapshot.realName === contract.realName && snapshot.maskedIdCard === contract.maskedIdCard
    ? { contract, phone: identity.phone }
    : null;
}

export async function signCreatorContract(
  userId: string,
  id: string,
  version: string,
  code: string,
  png: Buffer,
  clientMeta: ReturnType<typeof contractClientMeta>,
) {
  let written: string | undefined;
  try {
    return await db.$transaction(async (tx) => {
      await lockCreator(tx, userId);
      const pending = await pendingContract(tx, userId, id, version);
      if (!pending) return { error: "未找到可签署的协议，请刷新确认", status: 409 } as const;
      const sms = await verifySmsCode(pending.phone, code, contractSmsPurpose(id), tx);
      if (!sms.ok) return { error: sms.error || "验证码无效", status: 400 } as const;
      const signature = await storeSignature(png);
      written = signature.signatureUrl;
      const updated = await tx.creatorContract.update({
        where: { id, status: "PENDING" },
        data: { ...signature, status: "SIGNED", signedAt: new Date(), clientMeta },
      });
      await tx.auditLog.create({
        data: {
          userId,
          action: "creator_contract.signed",
          targetType: "creator_contract",
          targetId: id,
        },
      });
      return { data: contractView(updated) };
    });
  } catch (error) {
    if (written) {
      // 事务结果无法确认时保留原图，不删除可能已提交的存证。
      const row = await db.creatorContract
        .findUnique({ where: { id }, select: { signatureUrl: true } })
        .catch(() => undefined);
      if (row !== undefined && row?.signatureUrl !== written) await removeSignature(written);
    }
    throw error;
  }
}

export async function voidAndRequestResign(id: string, actorId: string) {
  return db.$transaction(async (tx) => {
    const contract = await tx.creatorContract.findUnique({ where: { id } });
    if (!contract || contract.status === "VOIDED") return null;
    await lockCreator(tx, contract.userId);
    const { count } = await tx.creatorContract.updateMany({
      where: { id, status: { not: "VOIDED" } },
      data: { status: "VOIDED" },
    });
    if (!count) return null;
    const identity = await approvedCreatorIdentity(tx, contract.userId);
    const next = await createPendingContract(
      tx,
      contract.userId,
      contract.applicationId,
      identity ?? {
        realName: contract.realName,
        idCardNo: contract.maskedIdCard,
      },
    );
    await tx.auditLog.create({
      data: {
        userId: actorId,
        action: "creator_contract.voided",
        targetType: "creator_contract",
        targetId: id,
        detail: next.id,
      },
    });
    return next;
  });
}
