// 订单结算（总纲 6.1 / 6.2）：学生执行类订单统一 学生 95% / 平台 5%。
// 不分来源、不随达人等级变化、按月结算，平台提供对账清单。
// 金额一律用「分」（整数）存储与计算，杜绝浮点误差。所有比例写死，禁止引用任何旧文档比例。

export const STUDENT_RATE_PCT = 95;
export const PLATFORM_RATE_PCT = 5;

export interface OrderSplit {
  totalCents: number; // 对外价总额
  studentCents: number; // 学生应得 95%
  platformCents: number; // 平台服务费 5%
}

/** 按 95/5 拆分订单总额。platform = round(total*5%)，student = total − platform，保证两者之和恰等于总额。 */
export function splitOrder(totalCents: number): OrderSplit {
  if (!Number.isSafeInteger(totalCents) || totalCents <= 0) {
    throw new Error("订单总额必须为正整数（分）");
  }
  const platformCents = Math.round((totalCents * PLATFORM_RATE_PCT) / 100);
  const studentCents = totalCents - platformCents;
  return { totalCents, studentCents, platformCents };
}

/** 按月汇总一批订单的结算口径（学生 / 平台两方各自应得合计）。 */
export interface SettlementSummary {
  orderCount: number;
  totalCents: number;
  studentCents: number;
  platformCents: number;
}

export function settleBatch(totals: readonly number[]): SettlementSummary {
  let totalCents = 0;
  let studentCents = 0;
  let platformCents = 0;
  for (const t of totals) {
    const s = splitOrder(t);
    totalCents += s.totalCents;
    studentCents += s.studentCents;
    platformCents += s.platformCents;
  }
  return { orderCount: totals.length, totalCents, studentCents, platformCents };
}

// 服务类型（总纲 5.2 Order.服务类型：种草/探店/KOC/代运营/套餐）。
export const ORDER_SERVICE_TYPES = ["note", "visit", "koc", "operation", "package"] as const;
export type OrderServiceType = (typeof ORDER_SERVICE_TYPES)[number];

// 订单状态机（总纲 5.2：待接 → 执行中 → 待验收 → 已结算；另有取消/争议兜底）。
export const ORDER_STATUSES = [
  "pending",
  "in_progress",
  "awaiting_accept",
  "settled",
  "cancelled",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** 状态流转白名单：只能按有向边前进，禁止回退或跳跃（已结算/取消为终态）。 */
const ORDER_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ["in_progress", "cancelled"],
  in_progress: ["awaiting_accept", "cancelled"],
  awaiting_accept: ["settled"],
  settled: [],
  cancelled: [],
};

export function canTransitionOrder(from: OrderStatus, to: OrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

// 对外价格表（总纲 6.2，商家付费价 / 结算基准）。仅存「对外价」与档位；
// 套餐内部成本（15/12/10 元/篇）为内部核算数字，永不对外、不写进本公开口径表。
export interface ServicePrice {
  type: OrderServiceType;
  name: string;
  minCents: number; // 起价
  maxCents: number | null; // 上界（区间）或 null（只有起价）
}

export const SERVICE_CATALOG: readonly ServicePrice[] = [
  { type: "note", name: "素人种草笔记", minCents: 5000, maxCents: null }, // 50 元/篇起
  { type: "visit", name: "校园达人探店", minCents: 15000, maxCents: 20000 }, // 150–200 元/人
  { type: "koc", name: "KOC 内容合作", minCents: 80000, maxCents: null }, // 800 元/篇起
  { type: "operation", name: "账号代运营", minCents: 980000, maxCents: null }, // 9800 元/月起
  { type: "package", name: "笔记套餐", minCents: 300000, maxCents: null }, // 3000 元起（100/200/500 篇）
];

export function servicePrice(type: OrderServiceType): ServicePrice | undefined {
  return SERVICE_CATALOG.find((s) => s.type === type);
}
