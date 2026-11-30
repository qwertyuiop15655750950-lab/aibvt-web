export const SITE_URL = "https://www.aibvt.com";
export const SITE_NAME = "红薯商书院";

export interface PageMetaInput {
  title: string;
  description: string;
  path: string;
  keywords?: string[];
}

export function pageMeta({ title, description, path, keywords }: PageMetaInput) {
  const url = `${SITE_URL}${path}`;
  const fullTitle = path === "/" ? `${SITE_NAME} | 小红书本地生活学习平台` : `${title} | ${SITE_NAME}`;
  return {
    title: fullTitle,
    description,
    keywords: keywords ?? ["小红书", "红薯商书院", "本地生活", "达人", "大学生"],
    alternates: { canonical: url },
    robots: { index: true, follow: true },
    openGraph: {
      title: fullTitle,
      description,
      url,
      siteName: SITE_NAME,
      type: "website",
    },
    twitter: { card: "summary_large_image", title: fullTitle, description },
  };
}

/** JSON.stringify 后转义 <，防标题含 </script> 闭合脚本块（2026-11-17 审查建议）。 */
export function jsonLdString(type: string, data: Record<string, unknown>): string {
  return JSON.stringify(jsonLd(type, data)).replace(/</g, "\\u003c");
}

export function jsonLd(type: string, data: Record<string, unknown>) {
  const base: Record<string, unknown> =
    type === "Organization"
      ? { name: SITE_NAME, url: SITE_URL, sameAs: [] as string[] }
      : {};
  return { "@context": "https://schema.org", "@type": type, ...base, ...data };
}
