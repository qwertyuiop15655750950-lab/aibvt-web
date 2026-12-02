import { revalidatePath } from "next/cache";
import { requireRole } from "@/lib/auth";
import { db } from "@/lib/db";
import { openTrainingAccount, registerTraining, trainingSchema } from "@/lib/training-signup";

export const dynamic = "force-dynamic";

export default async function TrainingPage() {
  await requireRole("admin");
  const rows = await db.trainingSignup.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <section>
      <h1>培训报名</h1>
      <form
        action={async (form) => {
          "use server";
          await requireRole("admin");
          const text = String(form.get("rows") ?? "").trim();
          if (text.length > 20000) throw new Error("名单过长");
          const lines = text.split(/\r?\n/).filter(Boolean);
          if (!lines.length || lines.length > 100) throw new Error("每次导入 1–100 行");
          const inputs = lines.map((line) => {
            const [name, school, phone] = line.split(",");
            return trainingSchema.parse({ name, school, phone });
          });
          for (const input of inputs) await registerTraining(input, "teacher_list");
          revalidatePath("/admin/training");
        }}
      >
        <label>
          老师名单（每行：姓名,学校,手机号）
          <textarea name="rows" required maxLength={20000} />
        </label>
        <button type="submit">批量导入</button>
      </form>
      <ul>
        {rows.map((row) => (
          <li key={row.id}>
            {row.name} · {row.school} · {row.source === "teacher_list" ? "老师名单" : "公开报名"}
            {row.accountOpened ? (
              " · 已开通"
            ) : (
              <form
                action={async () => {
                  "use server";
                  await requireRole("admin");
                  await openTrainingAccount(row.id);
                  revalidatePath("/admin/training");
                }}
              >
                <button type="submit">开通账号</button>
              </form>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
