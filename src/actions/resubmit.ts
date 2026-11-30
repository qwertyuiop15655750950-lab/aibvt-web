"use server";
// Resubmission of real-name verification materials (fix wave 1).
// Thin server-action wrapper around the internal submitVerification:
// the caller is always the session user — no userId is ever accepted
// from the client, so a user can only resubmit their own record.
// An approved user who resubmits is reset to pending (Task 3 behavior);
// the page shows an explicit confirmation before they submit.
// (Kept in its own module so src/actions/verification.ts stays NOT
// "use server" — submitVerification/reviewVerification take raw ids
// and must never be directly callable by a client.)
import { auth } from "@/lib/auth";
import { submitVerification, type VerificationFields, type VerificationFiles } from "./verification";

export async function resubmitVerification(fd: FormData): Promise<{ ok: boolean; error?: string }> {
  const session = await auth();
  const userId = (session?.user as { id?: string } | undefined)?.id;
  if (!userId) return { ok: false, error: "请先登录" };
  const memberType = String(fd.get("memberType") ?? "");
  if (memberType !== "merchant" && memberType !== "creator") {
    return { ok: false, error: "请选择会员类型" };
  }
  const str = (name: string) => String(fd.get(name) ?? "").trim();
  const file = (name: string) => {
    const f = fd.get(name);
    return f instanceof File && f.size > 0 ? f : null;
  };
  const fields: VerificationFields =
    memberType === "merchant"
      ? {
          realName: str("realName"),
          phone: str("phone"),
          idCardNo: str("idCardNo"),
          businessName: str("businessName"),
          businessLicenseNo: str("businessLicenseNo"),
        }
      : {
          realName: str("realName"),
          phone: str("phone"),
          idCardNo: str("idCardNo"),
          school: str("school"),
          studentId: str("studentId"),
        };
  const files: VerificationFiles =
    memberType === "merchant"
      ? { license: file("license"), idFront: file("idFront"), idBack: file("idBack") }
      : { studentCard: file("studentCard"), idFront: file("idFront") };
  return submitVerification(userId, memberType, fields, files);
}
