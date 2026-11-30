import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const TRACK_LABEL: Record<string, string> = {
  meiye: "美业",
  meizhuang: "美妆",
  lvyou: "旅游",
  shenghuo: "生活",
};

export const PLATFORM_LABEL: Record<string, string> = {
  douyin: "抖音",
  xiaohongshu: "小红书",
  shipinhao: "视频号",
};

// 达人标签（多选）：笔记/出镜/直播达人；素人另以“笔记素人”称呼，不在此表。
export const TAG_LABEL: Record<string, string> = {
  note: "笔记达人",
  camera: "出镜达人",
  live: "直播达人",
};

export function formatDate(d: Date | string | null | undefined): string {
  if (!d) return "";
  return new Date(d).toLocaleDateString("zh-CN", { year: "numeric", month: "2-digit", day: "2-digit" });
}
