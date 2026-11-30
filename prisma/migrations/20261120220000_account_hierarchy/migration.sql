BEGIN;
ALTER TYPE "Role" ADD VALUE IF NOT EXISTS 'agent_admin';
ALTER TYPE "MemberType" ADD VALUE IF NOT EXISTS 'student';
ALTER TYPE "MemberType" ADD VALUE IF NOT EXISTS 'agent';
COMMIT;

-- 未选择专业身份的普通账号统一视为学生端；保留 nullable 字段兼容历史库。
UPDATE "User" SET "memberType" = 'student' WHERE "memberType" IS NULL;
