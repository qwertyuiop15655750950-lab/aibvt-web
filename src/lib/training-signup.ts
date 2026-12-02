import { z } from "zod";
import { db } from "./db";

export const trainingSchema = z.object({
  name: z.string().trim().min(1).max(80),
  school: z.string().trim().min(1).max(120),
  phone: z
    .string()
    .trim()
    .regex(/^1\d{10}$/),
  major: z.string().trim().max(120).optional(),
  grade: z.string().trim().max(80).optional(),
  batch: z.string().trim().max(80).optional(),
  xhs: z.string().trim().max(120).optional(),
});

export async function registerTraining(
  input: z.infer<typeof trainingSchema>,
  source: "public_signup" | "teacher_list",
) {
  return db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${"training:" + input.phone}, 0))`;
    const found = await tx.trainingSignup.findFirst({
      where: { phone: input.phone },
      select: { id: true },
    });
    if (found) return;
    const { xhs, ...fields } = input;
    await tx.trainingSignup.create({ data: { ...fields, xhsAccount: xhs || null, source } });
  });
}

export async function openTrainingAccount(id: string) {
  return db.$transaction(async (tx) => {
    const entry = await tx.trainingSignup.findUnique({ where: { id } });
    if (!entry || entry.accountOpened) return;
    const user = await tx.user.upsert({
      where: { phone: entry.phone },
      update: {},
      create: { phone: entry.phone, memberType: "student", role: "member" },
    });
    if (user.status !== "active" || user.role !== "member")
      throw new Error("该手机号关联账号无法作为学员开通");
    await tx.trainingSignup.update({ where: { id }, data: { accountOpened: true } });
  });
}
