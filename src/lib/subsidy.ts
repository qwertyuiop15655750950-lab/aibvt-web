// 培训补贴核算（总纲 6.5）：政府补贴性职业技能培训，江苏/无锡口径，B 类生活服务相关。
// 补贴按「谁出资、补贴谁」；与订单流水完全隔离的两套账。金额单位「分」。
// 注意资格边界：普通在校低年级学生不在就业技能培训补贴对象内（可计入的主要是毕业学年学生、老师、企业人员）。

export type CertLevel = "junior" | "middle" | "senior" | "pass";

// 等级证书基准（江苏基准，B 类）：初级 800 / 中级 1200 / 高级 1800 元。
export const LEVEL_CERT_BASE: Readonly<Record<Exclude<CertLevel, "pass">, number>> = {
  junior: 80000,
  middle: 120000,
  senior: 180000,
};

// 培训合格证书：300–1000 元区间，下限 300 元（上限由项目核定）。
export const PASS_CERT_MIN = 30000;
export const PASS_CERT_MAX = 100000;

export const SHORTAGE_FACTOR = 1.3; // 紧缺型 +30%
export const EMPLOYMENT_FACTOR = 1.2; // 班次就业达标机构再 +20%

export interface SubsidyInput {
  level: CertLevel;
  headcount: number; // 人头数
  isShortage: boolean; // 紧缺型工种
  employmentTargetMet: boolean; // 班次就业达标
  passCertCents?: number; // 培训合格证书核定值（默认取下限 300 元）
}

/** 单人头补贴金额：等级证书取基准，合格证取核定值（区间 [300,1000]），再叠加紧缺/就业调整。 */
export function subsidyPerPerson(input: SubsidyInput): number {
  if (!Number.isSafeInteger(input.headcount) || input.headcount <= 0)
    throw new Error("人头数必须为正整数");
  let base: number;
  if (input.level === "pass") {
    base = input.passCertCents ?? PASS_CERT_MIN;
    if (base < PASS_CERT_MIN || base > PASS_CERT_MAX)
      throw new Error("培训合格证书核定值超出 300–1000 元区间");
  } else {
    base = LEVEL_CERT_BASE[input.level];
  }
  let per = base;
  if (input.isShortage) per = Math.round(per * SHORTAGE_FACTOR);
  if (input.employmentTargetMet) per = Math.round(per * EMPLOYMENT_FACTOR);
  return per;
}

/** 一批人头的补贴总额 = 单人 × 人头数。 */
export function subsidyTotal(input: SubsidyInput): number {
  return subsidyPerPerson(input) * input.headcount;
}
