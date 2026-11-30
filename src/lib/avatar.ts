// 头像上传：限制 2MB，落到 public/avatars（本地）或 OSS 公开桶，返回可直接访问的 URL。
import { savePublicImage } from "./uploads";

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

export async function saveAvatarFile(userId: string, file: File): Promise<string> {
  if (file.size > MAX_AVATAR_BYTES) throw new Error("头像不得超过 2MB");
  return savePublicImage("avatars", userId, file);
}
