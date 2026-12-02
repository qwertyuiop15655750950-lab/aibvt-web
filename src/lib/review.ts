import type { Platform, Prisma, PrismaClient } from "@prisma/client";
import { approvedCreatorIdentity, createPendingContract } from "./creator-contracts";
import { canTakeCreatorWork, lockCreator, SIGNED_CREATOR_REQUIRED } from "./creator-eligibility";
import { recruitSummary } from "./recruit";

export type ReviewDecision = "approved" | "rejected" | "needs_info";
export type SlotCategory = "camera" | "live" | "note" | "amateur";

// 名额类别 → Recruit 计数列（白名单，拼 SQL 时只用此处的值，防注入）
const SLOT_COLUMNS: Record<SlotCategory, { got: string; need: string }> = {
  camera: { got: "gotCamera", need: "needCamera" },
  live: { got: "gotLive", need: "needLive" },
  note: { got: "gotNote", need: "needNote" },
  amateur: { got: "gotAmateur", need: "needAmateur" },
};

export const SLOT_LABEL: Record<SlotCategory, string> = {
  camera: "出镜达人",
  live: "直播达人",
  note: "笔记达人",
  amateur: "笔记素人",
};

// 平台推断：推断不出返回 null（P1-13：不得默认小红书，不得编造）
function inferPlatform(accountUrl?: string | null): Platform | null {
  if (!accountUrl) return null;
  if (/douyin\.com/.test(accountUrl)) return "douyin";
  if (/xiaohongshu\.com|xhslink\.com/.test(accountUrl)) return "xiaohongshu";
  if (/shipinhao|weixin\.qq\.com/.test(accountUrl)) return "shipinhao";
  return null;
}

export async function reviewApplication(
  db: PrismaClient,
  id: string,
  decision: ReviewDecision,
  note: string | undefined,
  actorId: string,
  slotCategory?: SlotCategory | null,
) {
  if (decision === "rejected" && !note?.trim()) {
    throw new Error("拒绝申请须填写原因（review_note 必填）");
  }
  if (decision === "needs_info" && !note?.trim()) {
    throw new Error("要求补资料须填写说明（review_note 必填）");
  }
  return db.$transaction(
    async (tx) => {
      const app = await tx.application.findUnique({ where: { id } });
      if (!app) throw new Error("申请不存在");
      if (app.status !== "pending" && app.status !== "needs_info") {
        throw new Error(`申请已处理（${String(app.status)}），不可重复审核`);
      }
      // 原子守卫（2026-11-17 审查建议）：终局更新带读到的 status 条件，并发/重复审核时
      // 后到者影响 0 行即抛错回滚，不双重生效（名额递增本身已有原子条件）。
      const applyUpdate = async (data: Prisma.ApplicationUpdateManyMutationInput) => {
        const r = await tx.application.updateMany({ where: { id, status: app.status }, data });
        if (r.count !== 1) throw new Error("申请状态已变更，请刷新后重试");
        return { ...app, ...data };
      };

      if (decision === "approved") {
        const needsInfo = async (msg: string) => {
          const updated = await applyUpdate({ status: "needs_info", reviewNote: msg });
          await tx.auditLog.create({
            data: {
              userId: actorId,
              action: "application.needs_info",
              targetType: "application",
              targetId: id,
              detail: msg,
            },
          });
          return updated;
        };
        // P1-13：账号名为空不得编造“未命名达人”——转 needs_info，等补账号名
        const accountName = app.accountName?.trim();
        if (!accountName) return needsInfo("账号名为空，须补充账号名后才能通过审核");
        const platform = inferPlatform(app.accountUrl);
        if (!platform) return needsInfo("账号链接为空或无法识别平台，须补充账号链接");
        if (!app.userId) return needsInfo("请先绑定申请账号并完成达人实名认证");
        await lockCreator(tx, app.userId);

        // P0-7：关联招募的申请，通过即占名额。名额类别由审核时管理员选。
        const recruitId = app.recruitId;
        if (recruitId) {
          if (!(await canTakeCreatorWork(tx, app.userId)))
            return needsInfo(SIGNED_CREATOR_REQUIRED);
          const slot = slotCategory ?? app.slotCategory;
          if (!slot || !SLOT_COLUMNS[slot]) {
            throw new Error("审核通过须选择占用名额类别（出镜/直播/笔记达人/笔记素人）");
          }
          const cols = SLOT_COLUMNS[slot];
          // 原子条件递增：只有 got < need 时才 +1；影响 0 行即已招满，整个事务回滚。
          const affected = await tx.$executeRawUnsafe(
            `UPDATE "Recruit" SET "${cols.got}" = "${cols.got}" + 1 WHERE "id" = $1 AND "status" <> 'full' AND "${cols.got}" < "${cols.need}"`,
            recruitId,
          );
          if (affected === 0) throw new Error(`该招募${SLOT_LABEL[slot]}名额已招满`);
          // 招满后自动置 full
          const recruit = await tx.recruit.findUnique({ where: { id: recruitId } });
          if (recruit) {
            const s = recruitSummary(recruit);
            if (s.isFull && recruit.status !== "full") {
              await tx.recruit.update({ where: { id: recruitId }, data: { status: "full" } });
            }
          }
          const updated = await applyUpdate({
            status: "approved",
            reviewNote: note ?? null,
            slotCategory: slot,
          });
          await tx.auditLog.create({
            data: {
              userId: actorId,
              action: "application.approved",
              targetType: "application",
              targetId: id,
              detail: `占用名额：${SLOT_LABEL[slot]}`,
            },
          });
          return updated;
        }

        const identity = await approvedCreatorIdentity(tx, app.userId);
        if (!identity || !/^1\d{10}$/.test(identity.phone) || !identity.realName.trim())
          return needsInfo("请先完成达人实名认证，并确认实名手机号可用");
        if (
          await tx.creatorContract.findFirst({
            where: { userId: app.userId, status: { in: ["PENDING", "SIGNED"] } },
          })
        ) {
          return needsInfo("该用户已有待签或生效协议，请到我的协议查看");
        }
        const staged = await tx.influencer.createMany({
          data: {
            name: accountName,
            platform,
            track: app.track,
            userId: app.userId,
            tags: app.tags,
            city: app.city,
            status: "published",
            source: "application",
          },
          skipDuplicates: true, // 不以同名推定归属，也不覆盖已有达人档案。
        });
        if (!staged.count) return needsInfo("该用户或账号资料已存在，请核对归属后再审核");
        const updated = await applyUpdate({ status: "approved", reviewNote: note ?? null });
        await createPendingContract(tx, app.userId, id, identity);
        await tx.auditLog.create({
          data: {
            userId: actorId,
            action: "application.approved",
            targetType: "application",
            targetId: id,
            detail: note ?? null,
          },
        });
        return updated;
      }

      const updated = await applyUpdate({ status: decision, reviewNote: note ?? null });
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: `application.${decision}`,
          targetType: "application",
          targetId: id,
          detail: note ?? null,
        },
      });
      return updated;
    },
    { timeout: 20_000 },
  ); // 跨区数据库往返及等待名额行锁也计入交互事务时限。
}
