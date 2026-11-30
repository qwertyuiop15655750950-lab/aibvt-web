// 内容发布 / 下架：按类型分状态机、分字段（P0-1/P0-2 修复）。
//
// 状态机：
// - announcement / course / creator / job / influencer：draft → published → archived
// - recruit：没有 draft/published 态。发布 = 置为 open（可从 open/closing_soon/full 重开），
//   下架 = 置为 full（招满/关闭，前台置灰不可报名）。
//
// publishedAt 字段只存在于 announcement / job / recruit 三个 model，
// course / creator / influencer 没有该字段，写 update 时不得带 publishedAt。

type PublishableType = "announcement" | "course" | "creator" | "job" | "recruit" | "influencer";

const MODEL_KEY: Record<PublishableType, PublishableType> = {
  announcement: "announcement",
  course: "course",
  creator: "creator",
  job: "job",
  recruit: "recruit",
  influencer: "influencer",
};

// 只有这三个 model 有 publishedAt 字段（见 prisma/schema.prisma）
const HAS_PUBLISHED_AT: Record<PublishableType, boolean> = {
  announcement: true,
  course: false,
  creator: false,
  job: true,
  recruit: true,
  influencer: false,
};

const ALLOWED: Record<string, string[]> = {
  draft: ["published"],
  published: ["archived"],
  archived: [],
};

export function validateTransition(current: string, next: string): boolean {
  const allowed = ALLOWED[current] ?? [];
  if (!allowed.includes(next)) {
    throw new Error(`非法状态流转：${current} → ${next}`);
  }
  return true;
}

// 按类型校验发布/下架目标态。target 为 "publish" | "archive"，返回目标 status 值。
export function validateTransitionFor(type: PublishableType, current: string, target: "publish" | "archive"): string {
  if (type === "recruit") {
    if (target === "publish") {
      if (!["open", "closing_soon", "full"].includes(current)) {
        throw new Error(`非法状态流转：招募 ${current} → open`);
      }
      return "open";
    }
    if (!["open", "closing_soon"].includes(current)) {
      throw new Error(`非法状态流转：招募 ${current} → full`);
    }
    return "full";
  }
  const next = target === "publish" ? "published" : "archived";
  validateTransition(current, next);
  return next;
}

interface ModelLike {
  findUnique?: (args: { where: { id: string } }) => Promise<{ id: string; status: string; isSample?: boolean } | null>;
  update?: (args: { where: { id: string }; data: Record<string, unknown> }) => Promise<unknown>;
}

interface MinimalDb {
  announcement?: ModelLike;
  course?: ModelLike;
  creator?: ModelLike;
  job?: ModelLike;
  recruit?: ModelLike;
  influencer?: ModelLike;
  auditLog: {
    create: (args: { data: Record<string, unknown> }) => Promise<unknown>;
  };
}

export async function publishContent(db: MinimalDb, type: PublishableType, id: string, actorId: string) {
  const model = db[MODEL_KEY[type]];
  const row = await model?.findUnique?.({ where: { id } });
  if (!row) throw new Error("内容不存在");
  if (row.isSample) throw new Error("示例条目不可直接发布：须由正式内容替换流程去掉示例标记后才能发布");
  const nextStatus = validateTransitionFor(type, row.status, "publish");
  const data: Record<string, unknown> = { status: nextStatus };
  if (HAS_PUBLISHED_AT[type]) data.publishedAt = new Date();
  const updated = await model?.update?.({ where: { id }, data });
  await db.auditLog.create({ data: { userId: actorId, action: `${type}.publish`, targetType: type, targetId: id } });
  return updated as { status: string };
}

export async function archiveContent(db: MinimalDb, type: PublishableType, id: string, actorId: string) {
  const model = db[MODEL_KEY[type]];
  const row = await model?.findUnique?.({ where: { id } });
  if (!row) throw new Error("内容不存在");
  const nextStatus = validateTransitionFor(type, row.status, "archive");
  const updated = await model?.update?.({ where: { id }, data: { status: nextStatus } });
  await db.auditLog.create({ data: { userId: actorId, action: `${type}.archive`, targetType: type, targetId: id } });
  return updated as { status: string };
}
