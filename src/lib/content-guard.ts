// 公开页面数字禁区：除「招募费用」「岗位薪资」两类结构化字段外，
// 标题/简介/正文里不允许出现收益、佣金、分成、报价、金额等数字表述。
import { redactIdCards } from "./crypto-id";

const MONEY_CLAIM =
  /收益|佣金|分[成润]|抽成|报价|提成|返利|补贴|收入|报酬|售价|折扣|价格|费用|薪资|成本|利润|营收|变现|流水|[年月日]入|[¥￥$€£]|[\d一二三四五六七八九十百千万亿][\s,.\d]*(?:元|块|万|折|rmb|cny|usd)/i;
const PUBLIC_TEXT = /^(?:title|summary|body|content|source|teacher|name|categoryName|bio|creatorName|creatorBio|featuredTitle|requirements|workTitle|city|place|location|experience|jobType|applyMethod|alt|tags|audience)$/;

/** 公开展示的最后一道校验，覆盖导入和历史库；结构化招募费/岗位薪资不是自由文案。 */
export function publicText(value: string): string;
export function publicText(value: string | null): string | null;
export function publicText(value: string | null) {
  if (value == null) return value;
  return hasMoneyClaim(value) || /培训机构/.test(value) ? "内容待核实" : redactIdCards(value);
}

export function publicContent<T>(value: T): T {
  function clean(item: unknown, key = ""): unknown {
    if (typeof item === "string" && PUBLIC_TEXT.test(key)) return publicText(item);
    if (Array.isArray(item)) return item.map(child => clean(child, key));
    if (item && Object.getPrototypeOf(item) === Object.prototype) {
      return Object.fromEntries(Object.entries(item).map(([field, child]) => [field, clean(child, field)]));
    }
    return item;
  }
  return clean(value) as T;
}

export function hasMoneyClaim(text: string): boolean {
  return MONEY_CLAIM.test(text);
}

/** 入库前校验；命中即抛错，错误信息含字段名，便于后台直接提示。 */
export function assertPublicText(field: string, value: string | null | undefined): void {
  if (!value) return;
  if (hasMoneyClaim(value)) {
    throw new Error(`${field}不得出现收益、佣金、分成或金额数字`);
  }
  if (/培训机构/.test(value)) throw new Error(`${field}不得将平台描述为培训机构`);
}
