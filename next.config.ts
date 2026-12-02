import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  experimental: {
    serverActions: {
      // 2026-11-10 Task 7：注册一次传 3 张证件图（单张 ≤5MB，合计可达 15MB）。
      // Server Action 默认 body 上限只有 1MB，会在应用层按单张校验前直接 413；
      // 放宽到 20mb（与 nginx /auth/signup 的 client_max_body_size 20m 一致），
      // 超限仍由应用层 saveVerificationFile 按单张 ≤5MB 校验。
      bodySizeLimit: "20mb",
    },
  },
  async rewrites() {
    return {
      beforeFiles: [
        { source: "/uploads/contracts/:path*", destination: "/api/v1/contracts-static-denied" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            // Review browser violations before enforcement on static/ISR pages.
            key: "Content-Security-Policy-Report-Only",
            value:
              "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: https://*.oss-cn-qingdao.aliyuncs.com; media-src 'self' blob: https://aibvt-private-20261119.oss-cn-qingdao.aliyuncs.com; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'",
          },
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; media-src 'self' blob: https://aibvt-private-20261119.oss-cn-qingdao.aliyuncs.com; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: https:; font-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
