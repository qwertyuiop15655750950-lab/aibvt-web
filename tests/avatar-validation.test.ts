import { expect, test, vi } from "vitest";
import { POST } from "../src/app/api/v1/user/avatar/route";
import { db } from "../src/lib/db";
import { putObject } from "../src/lib/oss";
import { pngBytes } from "./fixtures/png";

vi.mock("@/lib/api-user", () => ({ activeApiUser: async () => ({ id: "avatar-test" }) }));
vi.mock("@/lib/db", () => ({ db: { user: { update: vi.fn() } } }));
vi.mock("@/lib/oss", () => ({ ossEnabled: () => true, putObject: vi.fn(), publicUrl: () => "https://example.test/avatar.png" }));

test("损坏头像不会写入存储或替换已保存的头像", async () => {
  const upload = (bytes: Uint8Array<ArrayBuffer>) => {
    const form = new FormData();
    form.set("file", new File([bytes], "avatar.png", { type: "image/png" }));
    return POST(new Request("http://localhost/api/v1/user/avatar", { method: "POST", body: form }));
  };
  expect((await upload(pngBytes.slice(0, 8))).status).toBe(400);
  expect(putObject).not.toHaveBeenCalled();
  expect(db.user.update).not.toHaveBeenCalled();
  expect((await upload(pngBytes)).status).toBe(200);
  expect(putObject).toHaveBeenCalledTimes(1);
  expect(db.user.update).toHaveBeenCalledTimes(1);
});
