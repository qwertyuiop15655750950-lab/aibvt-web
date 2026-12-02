// 对象存储（阿里云 OSS）薄封装。未配置密钥时 ossEnabled() 为 false，
// 上层 uploads/avatar 会退回本地磁盘，开发与测试不依赖网络。
import OSS from "ali-oss";

export type BucketKind = "public" | "private";

function env(name: string): string {
  return (process.env[name] ?? "").trim();
}

/** 只有密钥、区域、两个桶都齐了才启用 OSS。 */
export function ossEnabled(): boolean {
  return Boolean(
    env("OSS_ACCESS_KEY_ID") &&
      env("OSS_ACCESS_KEY_SECRET") &&
      env("OSS_REGION") &&
      env("OSS_PUBLIC_BUCKET") &&
      env("OSS_PRIVATE_BUCKET"),
  );
}

export function bucketName(kind: BucketKind): string {
  return kind === "public" ? env("OSS_PUBLIC_BUCKET") : env("OSS_PRIVATE_BUCKET");
}

/** 公开桶对象的直链；私有桶不要用它。 */
export function publicUrl(key: string): string {
  return `https://${bucketName("public")}.${env("OSS_REGION")}.aliyuncs.com/${key}`;
}

const clients = new Map<string, OSS>();

function clientFor(kind: BucketKind): OSS {
  const bucket = bucketName(kind);
  let client = clients.get(bucket);
  if (!client) {
    client = new OSS({
      region: env("OSS_REGION"),
      accessKeyId: env("OSS_ACCESS_KEY_ID"),
      accessKeySecret: env("OSS_ACCESS_KEY_SECRET"),
      bucket,
      secure: true,
      // 账号已禁用 V1 签名，必须走 OSS4-HMAC-SHA256（实测 2026-11-19）。
      authorizationV4: true,
    });
    clients.set(bucket, client);
  }
  return client;
}

export async function putObject(
  kind: BucketKind,
  key: string,
  body: Buffer,
  contentType: string,
): Promise<void> {
  await clientFor(kind).put(key, body, {
    mime: contentType,
    headers: { "Content-Type": contentType },
  });
}

export async function putPrivateVideo(
  key: string,
  file: string,
  contentType: string,
): Promise<void> {
  await clientFor("private").put(key, file, {
    mime: contentType,
    headers: { "Content-Type": contentType, "x-oss-object-acl": "private" },
  });
}

export async function privateVideoUrl(key: string): Promise<string> {
  return clientFor("private").signatureUrlV4("GET", 3600, {}, key);
}

export async function getObject(kind: BucketKind, key: string): Promise<Buffer | null> {
  try {
    const result = await clientFor(kind).get(key);
    return result.content ?? null;
  } catch {
    return null;
  }
}

export async function deleteObject(kind: BucketKind, key: string): Promise<boolean> {
  try {
    await clientFor(kind).delete(key);
    return true;
  } catch {
    return false;
  }
}
