import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readFile, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import sharp from "sharp";

const PNG = Buffer.from("89504e470d0a1a0a", "hex");
const IEND = Buffer.from("0000000049454e44ae426082", "hex");
const ROOT = "/uploads/contracts/";
const MAX_PNG = 512 * 1024;
export const MAX_SIGNATURE_BASE64 = Math.ceil(MAX_PNG / 3) * 4;

export async function signaturePng(base64: string) {
  const bytes = Buffer.from(base64, "base64");
  if (bytes.length > MAX_PNG || bytes.toString("base64") !== base64 ||
      !bytes.subarray(0, 8).equals(PNG) || !bytes.subarray(-12).equals(IEND)) return null;
  try {
    const image = sharp(bytes, { failOn: "warning", limitInputPixels: 1_048_576 });
    const meta = await image.metadata();
    if (meta.format !== "png" || (meta.pages ?? 1) !== 1) return null;
    const pixels = await image.flatten({ background: "#ffffff" }).greyscale().raw().toBuffer();
    let ink = 0;
    let paper = 0;
    for (const pixel of pixels) {
      if (pixel < 180) ink++;
      if (pixel > 220) paper++;
    }
    return ink >= 8 && paper >= 8 ? bytes : null;
  } catch {
    return null;
  }
}

function signatureFile(url: string) {
  const filename = /^\/uploads\/contracts\/([a-f0-9-]{36}\.png)$/.exec(url)?.[1];
  if (!filename) return null;
  return join(process.env.CONTRACT_UPLOAD_DIR || resolve("public", "uploads", "contracts"), filename);
}

export async function storeSignature(bytes: Buffer) {
  const signatureUrl = ROOT + randomUUID() + ".png";
  const file = signatureFile(signatureUrl)!;
  await mkdir(resolve(file, ".."), { recursive: true, mode: 0o700 });
  const fd = await open(file, "wx", 0o600);
  try {
    try {
      await fd.writeFile(bytes);
      await fd.sync();
    } finally {
      await fd.close();
    }
  } catch (error) {
    await unlink(file).catch(() => undefined);
    throw error;
  }
  return { signatureUrl, fileHash: createHash("sha256").update(bytes).digest("hex") };
}

export async function readSignature(url: string) {
  const file = signatureFile(url);
  return file ? readFile(file).catch(() => null) : null;
}

export async function removeSignature(url: string) {
  const file = signatureFile(url);
  if (file) await unlink(file).catch(() => undefined);
}
