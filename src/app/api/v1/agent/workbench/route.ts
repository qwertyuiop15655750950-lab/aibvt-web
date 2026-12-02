import { activeApiUser } from "@/lib/api-user";
import { ok } from "@/lib/api-response";
import { db } from "@/lib/db";
import { publicInfluencerWhere } from "@/lib/creator-eligibility";
import { publicText } from "@/lib/content-guard";
import { privateJson, forbidden, verifiedMember } from "@/lib/workbench-access";

export const dynamic = "force-dynamic";
const tierNames = { blue: "蓝V", yellow: "黄V", red: "红V" };
export async function GET(req: Request) {
  const user = await activeApiUser(req);
  if (!user || user.role !== "agent_admin" || !(await verifiedMember(user, "agent")))
    return forbidden();
  const [talents, recruits] = await Promise.all([
    db.influencer.findMany({
      where: publicInfluencerWhere,
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { name: true, platform: true, track: true, tags: true },
    }),
    db.recruit.findMany({
      where: { ownerId: user.id, isSample: false },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, title: true, status: true, city: true, feePerPerson: true },
    }),
  ]);
  return privateJson(
    ok({
      status: "approved",
      tier: user.agentTier && tierNames[user.agentTier],
      rights: ["发布招募", "脱敏浏览达人库", "审核平台明确指派的企业及老师申请"],
      talents: talents.map(({ name, ...row }, key) => ({
        ...row,
        key,
        displayName: (Array.from(publicText(name).trim())[0] || "") + "***",
      })),
      recruits,
    }),
  );
}
