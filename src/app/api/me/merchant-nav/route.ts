// Nav check: does the current user get a "我的招募" entry?
// Approved merchants only (DB check, not session claims). Anonymous or
// unapproved users get false. Kept as a tiny client-fetched route so the
// root layout never calls auth() — public pages are ISR (revalidate 3600)
// and a session read in the layout would force the whole site dynamic.
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await auth();
    const userId = (session?.user as { id?: string } | undefined)?.id;
    if (!userId) return NextResponse.json({ showMerchantRecruits: false, showAgentReview: false });
    const user = await db.user.findUnique({
      where: { id: userId },
      include: { verification: true },
    });
    const show =
      !!user &&
      user.status === "active" &&
      user.memberType === "merchant" &&
      user.verification?.memberType === "merchant" &&
      user.verification.status === "approved";
    const showAgentReview =
      user?.status === "active" &&
      user.role === "agent_admin" &&
      user.memberType === "agent" &&
      user.verification?.memberType === "agent" &&
      user.verification.status === "approved";
    return NextResponse.json({ showMerchantRecruits: show, showAgentReview });
  } catch {
    return NextResponse.json({ showMerchantRecruits: false, showAgentReview: false });
  }
}
