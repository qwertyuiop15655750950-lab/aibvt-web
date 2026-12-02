import type { MemberType, Prisma, User } from "@prisma/client";
import { db } from "@/lib/db";
import { roleAllowed } from "@/lib/auth-helpers";
import { ApiErrorCode, fail, jsonResponse, type ApiResponse } from "@/lib/api-response";

export function privateJson<T>(body: ApiResponse<T>, status = 200) {
  const response = jsonResponse(body, status);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}

export const forbidden = () =>
  privateJson(fail("无权限或尚未通过身份核实", ApiErrorCode.FORBIDDEN), 403);

export const approvedIdentity = (memberType: MemberType) => ({
  memberType,
  status: "approved" as const,
});

export const verifiedAccount = (memberType: MemberType) => ({
  status: "active" as const,
  memberType,
  verification: { is: approvedIdentity(memberType) },
});

export async function verifiedMember(user: User | null, memberType: MemberType) {
  return (
    user?.status === "active" &&
    user.memberType === memberType &&
    !!(await db.verification.findFirst({
      where: { userId: user.id, ...approvedIdentity(memberType) },
      select: { id: true },
    }))
  );
}

export const verifiedAgent = { ...verifiedAccount("agent"), role: "agent_admin" as const };

export function verificationScope(
  actor: Pick<User, "id" | "role" | "status">,
): Prisma.VerificationWhereInput {
  if (actor.status === "active" && roleAllowed(actor.role, "admin")) return {};
  return {
    assignedAgentId: actor.id,
    assignedAgent: { is: verifiedAgent },
    userId: { not: actor.id },
    memberType: { in: ["creator", "merchant"] },
  };
}
