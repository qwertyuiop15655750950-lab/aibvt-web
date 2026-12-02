import assert from "node:assert/strict";
import { signJwt } from "../src/lib/auth-context";
import { db } from "../src/lib/db";
import { advanceOrder, generateMonthlySettlements } from "../src/lib/order-flow";
import { GET as listInfluencers } from "../src/app/api/v1/influencers/route";
import { POST as createOrder } from "../src/app/api/v1/orders/route";
import { POST as invite } from "../src/app/api/v1/invitations/route";
import { POST as openTier } from "../src/app/api/v1/member-tier/route";
import { POST as signup } from "../src/app/api/v1/training-signup/route";
import { POST as subsidy } from "../src/app/api/v1/subsidy-records/route";

async function main() {
  const database = new URL(process.env.DATABASE_URL ?? "postgresql://localhost/");
  if (
    !["localhost", "127.0.0.1"].includes(database.hostname) ||
    database.pathname !== "/aibvt_test"
  ) {
    throw new Error("请使用独立的本机 aibvt_test 数据库");
  }
  if (
    (await db.user.count()) ||
    (await db.trainingSignup.count()) ||
    (await db.settlement.count())
  ) {
    throw new Error("验收需要迁移后的空测试数据库");
  }
  const secret = "local-test-only-aibvt-business-verification";
  process.env.JWT_SECRET = secret;
  process.env.NEXTAUTH_SECRET = secret;
  const request = (body: unknown, id?: string) =>
    new Request("http://localhost", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(id ? { Authorization: "Bearer " + signJwt({ sub: id }, secret) } : {}),
      },
      body: JSON.stringify(body),
    });
  const admin = await db.user.create({ data: { role: "admin" } });
  const student = await db.user.create({
    data: {
      memberType: "creator",
      verification: {
        create: {
          memberType: "creator",
          status: "approved",
          realName: "测试学生",
          phone: "13000000001",
          idCardNo: "masked",
          studentId: "fixture",
        },
      },
    },
  });
  const app = await db.application.create({
    data: {
      userId: student.id,
      city: "无锡",
      track: "meiye",
      contact: "fixture",
      status: "approved",
    },
  });
  await db.creatorContract.create({
    data: {
      userId: student.id,
      applicationId: app.id,
      templateVersion: "fixture",
      contentSnapshot: "fixture",
      realName: "测试学生",
      maskedIdCard: "masked",
      status: "SIGNED",
    },
  });
  const creator = await db.influencer.create({
    data: {
      userId: student.id,
      name: "测试学生",
      platform: "douyin",
      track: "meiye",
      fansCount: 999,
    },
  });
  const hidden = await db.influencer.create({
    data: { name: "隐藏达人", platform: "douyin", track: "meiye", fansCount: 999, amateur: true },
  });
  const merchant = await db.user.create({
    data: {
      memberType: "merchant",
      verification: {
        create: {
          memberType: "merchant",
          status: "approved",
          realName: "测试商家",
          phone: "13000000002",
          idCardNo: "masked",
        },
      },
    },
  });
  const agent = await db.user.create({
    data: {
      memberType: "agent",
      role: "agent_admin",
      verification: {
        create: {
          memberType: "agent",
          status: "approved",
          realName: "测试代理",
          phone: "13000000003",
          idCardNo: "masked",
        },
      },
    },
  });

  const result = await createOrder(
    request({ influencerId: creator.id, serviceType: "note", totalCents: 5000 }, merchant.id),
  );
  assert.equal(result.status, 201);
  const {
    data: { id },
  } = await result.json();
  const order = await db.order.findUniqueOrThrow({ where: { id } });
  assert.deepEqual([order.studentCents, order.platformCents], [4750, 250]);
  assert.equal(await advanceOrder(id, "settled"), false);
  for (const status of ["in_progress", "awaiting_accept", "settled"] as const)
    assert.equal(await advanceOrder(id, status), true);
  await db.order.update({ where: { id }, data: { settledAt: new Date("2026-11-10T00:00:00Z") } });
  assert.equal(await generateMonthlySettlements("2026-11", new Date("2026-12-01T00:00:00Z")), 2);
  assert.equal(await generateMonthlySettlements("2026-11", new Date("2026-12-01T00:00:00Z")), 0);
  assert.equal(
    (
      await db.settlement.findFirstOrThrow({
        where: { period: "2026-11", party: "student", userId: student.id },
      })
    ).totalCents,
    4750,
  );
  console.log("订单落库 4750/250；拒绝跳级；月结重复执行新增 0 条");

  const {
    data: { items },
  } = await (await listInfluencers(new Request("http://localhost"))).json();
  assert.equal(items.find((row: { id: string }) => row.id === creator.id)?.tier, "amateur");
  assert.equal(
    items.some((row: { id: string }) => row.id === hidden.id),
    false,
  );
  console.log("公开达人接口：999 粉为素人等级，隐藏标记被排除");

  const data = { name: "测试", school: "测试学校", phone: "13000000004", consent: true };
  const trainingRequest = (body: unknown, id?: string) => request(body, id ?? "anonymous");
  assert.equal((await signup(trainingRequest(data))).status, 200);
  assert.equal((await signup(trainingRequest(data))).status, 200);
  assert.equal(
    (
      await signup(
        trainingRequest({ ...data, phone: "13000000005", source: "teacher_list" }, admin.id),
      )
    ).status,
    200,
  );
  const training = await db.trainingSignup.findMany({ select: { source: true } });
  assert.deepEqual(training.map((row) => row.source).sort(), ["public_signup", "teacher_list"]);
  console.log("培训报名手机号去重与来源区分通过");

  const recruit = await db.recruit.create({
    data: {
      ownerId: agent.id,
      title: "测试",
      city: "无锡",
      place: "测试",
      eventAt: new Date(),
      content: "测试",
    },
  });
  for (const [tier, expected] of [
    ["blue", 403],
    ["yellow", 200],
  ] as const) {
    assert.equal((await openTier(request({ userId: agent.id, tier }, admin.id))).status, 200);
    assert.equal(
      (await invite(request({ influencerId: creator.id, recruitId: recruit.id }, agent.id))).status,
      expected,
    );
  }
  console.log("实际邀约路由：蓝V HTTP 403，黄V HTTP 200");

  const response = await subsidy(
    request(
      {
        partyType: "school",
        partyName: "测试学校",
        level: "junior",
        headcount: 2,
        isShortage: true,
        employmentTargetMet: true,
      },
      admin.id,
    ),
  );
  assert.equal(response.status, 201);
  assert.equal((await response.json()).data.totalCents, 249600);
  assert.equal(await db.order.count(), 1);
  console.log("补贴 2 人合计 249600 分；订单账目无新增");
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
