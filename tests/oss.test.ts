import { afterEach, expect, test, vi } from "vitest";
import { bucketName, ossEnabled, publicUrl } from "../src/lib/oss";

const KEYS = [
  "OSS_ACCESS_KEY_ID",
  "OSS_ACCESS_KEY_SECRET",
  "OSS_REGION",
  "OSS_PUBLIC_BUCKET",
  "OSS_PRIVATE_BUCKET",
];

function stub(values: Record<string, string>) {
  for (const k of KEYS) vi.stubEnv(k, values[k] ?? "");
}

afterEach(() => vi.unstubAllEnvs());

test("缺任一配置时不启用 OSS，调用方回退本地磁盘", () => {
  stub({
    OSS_ACCESS_KEY_ID: "ak",
    OSS_ACCESS_KEY_SECRET: "sk",
    OSS_REGION: "oss-cn-qingdao",
    OSS_PUBLIC_BUCKET: "pub",
  });
  expect(ossEnabled()).toBe(false);
});

test("五项齐全时启用，并能拼出公开桶直链", () => {
  stub({
    OSS_ACCESS_KEY_ID: "ak",
    OSS_ACCESS_KEY_SECRET: "sk",
    OSS_REGION: "oss-cn-qingdao",
    OSS_PUBLIC_BUCKET: "aibvt-public",
    OSS_PRIVATE_BUCKET: "aibvt-private",
  });
  expect(ossEnabled()).toBe(true);
  expect(bucketName("public")).toBe("aibvt-public");
  expect(bucketName("private")).toBe("aibvt-private");
  expect(publicUrl("avatars/u1.jpg")).toBe(
    "https://aibvt-public.oss-cn-qingdao.aliyuncs.com/avatars/u1.jpg",
  );
});
