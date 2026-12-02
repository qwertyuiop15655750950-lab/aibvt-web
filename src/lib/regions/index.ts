// 地区匹配与筛选条件：游客申请、后台发布、商家招募、达人入驻、小程序筛选共用同一套规则。
// 分级：省 exact → province，市 contains（存“省 + 市”）→ city，区县 exact → district，街道 contains → street。
import { CITY_INDEX, DISTRICT_IDS, PROVINCES } from "./regions/data";

export type RegionLevel = "province" | "city" | "district" | "street";
export type RegionFields = {
  province: string | null;
  city: string | null;
  district: string | null;
  street: string | null;
  regionLevel: string | null;
};
export type RegionMatch = { level: "none" } | { level: RegionLevel; value: string };

const clean = (v: unknown) => String(v ?? "").replace(/^[\s\u3000]+|[\s\u3000]+$/g, "");
const normalize = (v: unknown) =>
  clean(v).replace(
    /(?:壮族|回族|维吾尔|特别)|(?:省|市|自治区|自治州|地区|盟|街道|镇|乡|区|县)$/g,
    "",
  );
const HOMONYM_ID = /^([^-]+)-([^-]+)-([^-]+)$/;
const MUNICIPALITY = /^(北京|上海|天津|重庆|香港|澳门)$/;

export const MAX_REGION_LENGTH = 40;

function full(name: unknown): string {
  const exact = clean(name);
  const n = normalize(name);
  if (!n) return "";
  const pick = (same: (x: string) => boolean) => {
    for (const p of PROVINCES) {
      if (same(p.n)) return p.n;
      for (const c of p.c) if (c.n !== p.n && same(c.n)) return c.n;
    }
    return "";
  };
  return pick((x) => clean(x) === exact) || pick((x) => normalize(x) === n);
}

/** 省级名称：省名或省名的去后缀写法（如“江苏省”“江苏”）。 */
export function provinceOf(name: unknown): string {
  const n = normalize(name);
  const p = PROVINCES.find((x) => clean(x.n) === clean(name) || normalize(x.n) === n);
  return p ? p.n : "";
}

function cityInfo(city: string) {
  if (!city) return null;
  const info = CITY_INDEX[city] || CITY_INDEX[provinceOf(city)];
  return info ? { p: info.p, info } : null;
}

/** 市级展示名：普通地级市为“江苏市”，直辖市为“北京市”。 */
export function cityNameOf(city: string): string {
  const c = full(city);
  const hit = cityInfo(c);
  if (!hit) return city;
  return hit.p === c || (MUNICIPALITY.test(hit.p) && (c === hit.p || c === "市")) ? hit.p + "市" : c;
}

/** 城市（或直辖市的省）下可选的真实区县：去掉与城市同名条目与“省直辖县级行政区划”虚拟分组。 */
export function districtNamesOf(city: string): string[] {
  const c = full(city);
  const hit = cityInfo(c);
  if (!c || !hit) return [];
  return hit.info.d.filter(
    (d) => d !== c && !/^.+-(省|自治区)直辖县级行政区划$/.test(d),
  );
}

function cityOfDistrictId(id: string): string {
  const m = HOMONYM_ID.exec(id);
  return m ? m[2] : "";
}

/** 区县重名时的“省 - 市 - 区县”ID；未重名返回原名。 */
function districtIdOf(city: string, district: string): string {
  return DISTRICT_IDS[city + "|" + district] || district;
}

function isDistrictName(districts: string[], value: string): boolean {
  const n = normalize(value);
  if (!n || !districts.some((d) => normalize(d) === n)) return false;
  return !districts.some((d) => {
    const dn = normalize(d);
    return !!dn && n.length > dn.length && n.indexOf(dn) >= 0;
  });
}

/** 区县 ID 或原名 → 区县全名。 */
export function districtNameOf(value: unknown): string {
  const s = clean(value);
  const m = HOMONYM_ID.exec(s);
  return m ? m[3] : s;
}

/** 区县解析：面板里的“省 - 市 - 区县”ID，或全国唯一的重名区县原名。 */
function districtOf(value: string): RegionMatch | null {
  const id = HOMONYM_ID.exec(value);
  if (id) {
    const hit = districtNamesOf(id[2]).find((d) => d === id[3]);
    return hit ? { level: "district", value: districtIdOf(id[2], hit) } : null;
  }
  const n = normalize(value);
  const cities: string[] = [];
  for (const p of PROVINCES) {
    if (normalize(value) === p.n) continue;
    for (const c of p.c) if (normalize(value) !== c.n && !cities.includes(c.n)) cities.push(c.n);
  }
  const hits = cities.filter((city) => districtNamesOf(city).some((d) => normalize(d) === n));
  if (hits.length !== 1) return null;
  const hit = districtNamesOf(hits[0]).find((d) => normalize(d) === n);
  return hit ? { level: "district", value: districtIdOf(hits[0], hit) } : null;
}

/**
 * 解析一处地区：省 / 市 / 区县 / 街道（“xx街道 / xx镇 / xx乡”）。
 * 无法识别的自由文本与“全部”返回 none，由调用方决定是否按旧文本放行。
 */
export function matchRegion(selector: unknown): RegionMatch {
  const s = clean(selector);
  if (!s || s.length > 120 || normalize(s) === "全部") return { level: "none" };
  const district = districtOf(s);
  if (district) return district;
  const province = provinceOf(s);
  if (province) return { level: "province", value: province };
  const city = full(s);
  if (city) return { level: "city", value: cityNameOf(city) };
  if (/[镇乡街道]$/.test(s)) return { level: "street", value: s.slice(0, MAX_REGION_LENGTH) };
  return { level: "none" };
}

/**
 * 把地区写进模型字段：市存“省 + 市”（与旧数据格式一致），同时记录 province / district / street。
 * 省名即城市名（北京 / 上海 / 天津 / 重庆 / 香港 / 澳门）时 city 与 province 相同。
 */
export function regionFields(match: RegionMatch, fallback = ""): RegionFields {
  const empty: RegionFields = {
    province: null,
    city: null,
    district: null,
    street: null,
    regionLevel: null,
  };
  if (match.level === "none") {
    const city = clean(fallback).slice(0, 100);
    return { ...empty, city: city || null, regionLevel: city ? "legacy" : null };
  }
  if (match.level === "province") {
    const p = match.value;
    return {
      province: p,
      city: p,
      district: null,
      street: null,
      regionLevel: MUNICIPALITY.test(p) ? "city" : "province",
    };
  }
  if (match.level === "city") {
    const c = full(match.value);
    return {
      province: provinceOf(c) || null,
      city: match.value,
      district: null,
      street: null,
      regionLevel: "city",
    };
  }
  if (match.level === "district") {
    const city = cityOfDistrictId(match.value);
    const district = districtNameOf(match.value);
    return {
      province: provinceOfCity(city) || null,
      city: city ? cityNameOf(city) : null,
      district,
      street: null,
      regionLevel: "district",
    };
  }
  const street = clean(match.value).slice(0, MAX_REGION_LENGTH);
  return { province: null, city: null, district: null, street, regionLevel: "street" };
}

/** 城市文本所属的省（旧数据“无锡”也能查到“江苏”）。 */
export function provinceOfCity(city: unknown): string {
  const c = full(city);
  const hit = c ? cityInfo(c) : null;
  return (hit && hit.p) || "";
}

/**
 * 表单 → 模型字段。表单提交一个地区（省 / 市 / 区县 / 街道任选）：
 * - city：兼容旧表单，可在“省 + 城市”或城市名；
 * - province + district：级联选择（district 缺省时按省筛到全省，否则到市）。
 */
export function regionFromForm(form: FormData): RegionFields {
  const region = clean(form.get("region"));
  const city = clean(form.get("city"));
  if (region) return regionFields(matchRegion(region));
  const district = clean(form.get("district"));
  const province = clean(form.get("province"));
  if (district) return regionFields(matchRegion(district));
  const match = matchRegion(city);
  if (match.level !== "none" || !province) return regionFields(match, city);
  const p = provinceOf(province);
  return regionFields(p ? { level: "province", value: p } : { level: "none" }, "");
}

/** 记录展示所在地：结构化字段优先，只有旧 city / location 时原样显示。 */
export function regionLabel(row: {
  province?: string | null;
  city?: string | null;
  district?: string | null;
  street?: string | null;
  location?: string | null;
}): string {
  const city = clean(row.city);
  const p = provinceOf(row.province) || provinceOfCity(city);
  if (!p && !city) return clean(row.location);
  const provinceText = !p ? "" : MUNICIPALITY.test(p) ? p + "市" : p + "省";
  const c = full(city);
  const cityText = c ? cityNameOf(c) : city;
  const sub = districtNameOf(row.district) || clean(row.street);
  return [provinceText, cityText, sub].filter(Boolean).join(" / ");
}

/** 服务端筛选条件：省 exact；市 contains（旧数据“江苏 · 无锡”也能命中）；区县 exact；街道 / 区县文本 contains。 */
export function regionWhere(selector: unknown, textFields: string[]) {
  const match = matchRegion(selector);
  if (match.level === "none") return null;
  const text = (value: string) => textFields.map((field) => ({ [field]: { contains: value } }));
  if (match.level === "province")
    return { OR: [{ province: match.value }, ...text(match.value)] };
  if (match.level === "city") {
    const short = match.value.replace(/市$/, "");
    return { OR: [{ city: { contains: match.value } }, { city: { contains: short } }, ...text(short)] };
  }
  return {
    OR: [{ district: match.value }, ...text(districtNameOf(match.value)), ...text(match.value)],
  };
}

/** 树形接口（后台表单 / 图片化选择器）：省 → 市 → 区县。 */
export function regionTree() {
  return PROVINCES.map((p) => ({
    name: p.n,
    cities: p.c
      .filter((c) => c.n.indexOf("-") < 0)
      .map((c) => ({
        name: c.n,
        districts: districtNamesOf(c.n).map((d) => ({
          value: districtIdOf(c.n, d),
          label: d,
        })),
      })),
  }));
}
