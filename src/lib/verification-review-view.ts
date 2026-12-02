import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { redactIdCards } from "@/lib/crypto-id";
import { readVerificationFile } from "@/lib/uploads";

const documents = {
  licenseFile: "营业执照",
  studentCardFile: "学生证",
  idFrontFile: "身份证正面",
  idBackFile: "身份证反面",
};
const fileFields = {
  licenseFile: true,
  studentCardFile: true,
  idFrontFile: true,
  idBackFile: true,
} as const;
const mediaTypes: Record<string, string> = { jpg: "jpeg", jpeg: "jpeg", webp: "webp", png: "png" };

export async function verificationRows(where: Prisma.VerificationWhereInput) {
  const rows = await db.verification.findMany({
    where,
    orderBy: { createdAt: "asc" },
    take: 50,
    select: {
      id: true,
      memberType: true,
      realName: true,
      status: true,
      businessName: true,
      school: true,
      ...fileFields,
    },
  });
  return rows.map(({ licenseFile, studentCardFile, idFrontFile, idBackFile, ...row }) => ({
    ...row,
    realName: redactIdCards(row.realName),
    businessName: redactIdCards(row.businessName),
    school: redactIdCards(row.school),
    files: Object.entries({ licenseFile, studentCardFile, idFrontFile, idBackFile }).flatMap(
      ([key, file]) => (file ? [{ key, label: documents[key as keyof typeof documents] }] : []),
    ),
  }));
}

export async function verificationFile(where: Prisma.VerificationWhereInput, key: string) {
  const row = await db.verification.findFirst({ where, select: fileFields });
  if (!row) return new Response(null, { status: 403 });
  if (!Object.hasOwn(documents, key)) return new Response(null, { status: 400 });
  const file = row[key as keyof typeof documents];
  if (!file) return new Response(null, { status: 404 });
  const buf = await readVerificationFile(file);
  if (!buf) return new Response(null, { status: 404 });
  const mime = mediaTypes[file.split(".").at(-1) ?? ""];
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": mime ? "image/" + mime : "application/octet-stream",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
