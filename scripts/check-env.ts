// 生产环境配置自检：部署前运行，缺失关键变量即非零退出，避免带「降级后门」上线。
// 用法：npm run check:env          （按 production 标准校验）
//       tsx scripts/check-env.ts
// 与 src/lib/crypto-id.ts 的 fail-closed 互补：这里在部署阶段一次性兜底列出全部缺口。

const REQUIRED = {
  DATABASE_URL: "PostgreSQL 连接串",
  NEXTAUTH_SECRET: "NextAuth/JWT 签名密钥（小程序 JWT 登录依赖）",
  ID_CARD_ENCRYPTION_KEY: "身份证 AES-256-GCM 加密密钥（缺失会在运行时抛错，无法实名）",
  ID_CARD_HASH_SALT: "实名去重哈希盐",
  ALIYUN_ACCESS_KEY_ID: "阿里云短信 AccessKeyId",
  ALIYUN_ACCESS_KEY_SECRET: "阿里云短信 AccessKeySecret",
  ALIYUN_SMS_SIGN_NAME: "短信签名",
  ALIYUN_SMS_TEMPLATE_CODE: "短信模板代码",
  WECHAT_APPID: "小程序 AppID",
  WECHAT_SECRET: "小程序 AppSecret",
} as const;

const OSS_REQUIRED = {
  OSS_ACCESS_KEY_ID: "阿里云 OSS AccessKeyId",
  OSS_ACCESS_KEY_SECRET: "阿里云 OSS AccessKeySecret",
  OSS_REGION: "OSS 区域（如 oss-cn-qingdao）",
  OSS_PUBLIC_BUCKET: "OSS 公开桶",
  OSS_PRIVATE_BUCKET: "OSS 私有桶",
} as const;

function missing(vars: Record<string, string>): string[] {
  return Object.entries(vars)
    .filter(([key]) => !(process.env[key] ?? "").trim())
    .map(([key, desc]) => `${key}（${desc}）`);
}

const coreMissing = missing(REQUIRED);
// OSS 若「部分配置」也算缺失：四个变量要全齐，否则退本地磁盘（生产不推荐）。
const ossConfigured = Object.keys(OSS_REQUIRED).filter((k) => (process.env[k] ?? "").trim()).length;
const ossMissing = ossConfigured > 0 ? missing(OSS_REQUIRED) : [];

const problems = [...coreMissing, ...ossMissing];

if (problems.length) {
  console.error("❌ 生产环境配置自检未通过，以下变量缺失或为空：\n");
  for (const p of problems) console.error(`  - ${p}`);
  if (ossConfigured === 0) {
    console.error(
      "\n  ⚠️ OSS 完全未配置：证件图/视频将回退本地磁盘，仅限开发环境；生产请配置 OSS。",
    );
  }
  console.error("\n请参照 .env.example 补全后再部署。");
  process.exit(1);
}

console.log("✅ 生产环境配置自检通过：所有必需变量已配置。");
