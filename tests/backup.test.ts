import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { expect, test } from "vitest";

const script = readFileSync("deploy/backup.sh", "utf8");

test("备份脚本包含严格模式、数据库与上传目录备份、保留期和定时示例", () => {
  expect(script).toContain("set -euo pipefail");
  expect(script).toContain("pg_dump");
  expect(script).toContain("gzip");
  expect(script).toContain('tar -C "$UPLOAD_DIR"');
  expect(script).toContain(
    'CONTRACT_UPLOAD_DIR="${CONTRACT_UPLOAD_DIR:-/var/www/aibvt/public/uploads/contracts}"',
  );
  expect(script).toContain('tar -C "$CONTRACT_UPLOAD_DIR" -czf "$temp/contracts.tar.gz" .');
  expect(script).toContain("0 2 * * *");
  expect(script).toContain("-mmin +20160");
});

test("实际清理规则只删除超过14天的备份目录", () => {
  const root = mkdtempSync(join(tmpdir(), "aibvt-retention-"));
  try {
    const old = join(root, "aibvt-backup-old");
    const recent = join(root, "aibvt-backup-recent");
    for (const dir of [old, recent]) {
      mkdirSync(dir);
      writeFileSync(join(dir, "data.gz"), "fixture");
    }
    const ago = (days: number) => new Date(Date.now() - days * 86400000);
    utimesSync(old, ago(15), ago(15));
    utimesSync(recent, ago(2), ago(2));
    const cleanup = script.split(/\r?\n/).find((line) => line.startsWith('find "$BACKUP_DIR"'));
    expect(cleanup).toBeTruthy();
    const bash = process.platform === "win32" ? "C:/Program Files/Git/bin/bash.exe" : "bash";
    const dir =
      process.platform === "win32"
        ? root.replace(/\\/g, "/").replace(/^([A-Za-z]):/, (_, d: string) => `/${d.toLowerCase()}`)
        : root;
    const result = spawnSync(bash, ["-c", cleanup!], {
      env: { ...process.env, BACKUP_DIR: dir },
      encoding: "utf8",
    });
    expect(result.status, result.stderr).toBe(0);
    expect(existsSync(old)).toBe(false);
    expect(readFileSync(join(recent, "data.gz"), "utf8")).toBe("fixture");
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
