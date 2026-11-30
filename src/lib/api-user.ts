import { getAuthContext } from "./auth-context";
import { db } from "./db";

export async function activeApiUser(req: Request) {
  const ctx = await getAuthContext(req.headers);
  if (!ctx) return null;
  const user = await db.user.findUnique({ where: { id: ctx.id } });
  return user?.status === "active" ? user : null;
}
