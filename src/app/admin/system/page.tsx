import { db } from "@/lib/db";
export const dynamic = "force-dynamic";
export default async function AdminSystemPage() {
  let logs: { id: string; action: string; targetType: string; createdAt: Date }[] = [];
  let error = false;
  try {
    logs = await db.auditLog.findMany({
      select: { id: true, action: true, targetType: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
  } catch {
    error = true;
  }
  return (
    <section className="bg-surface-container border border-outline-variant rounded-md p-gutter-lg">
      <h2 className="font-headline text-title-lg">操作记录</h2>
      {error ? (
        <p role="alert">操作记录暂时无法读取，请稍后重试。</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead>
              <tr>
                <th className="p-gutter-md">时间</th>
                <th className="p-gutter-md">操作</th>
                <th className="p-gutter-md">对象类型</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id} className="border-t border-outline-variant">
                  <td className="p-gutter-md">{log.createdAt.toISOString()}</td>
                  <td className="p-gutter-md">{log.action}</td>
                  <td className="p-gutter-md">{log.targetType}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!logs.length && <p>暂无操作记录</p>}
        </div>
      )}
    </section>
  );
}
