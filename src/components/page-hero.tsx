import type { ReactNode } from "react";

// 列表页共享红色头块（2026-11-10）：红底圆角卡片、白字标题+副标题，
// 样式与首页 Hero 同套（红 #FF2442、圆角、留边）。标题副标题由各页原样传入。
// 贴纸（2026-11-10）：各页传透明底白描边人物 PNG，绝对定位右侧、突破红块上下沿；手机端隐藏。
// 副标题 3 行（2026-11-10）：各页传 subLines（3 条），每条独立成行；旧 sub 兼容保留。
// 规则：副标题最多 3 行，超过做文字精简（2026-11-10 用户定）。
export default function PageHero({
  title,
  sub,
  subLines,
  sticker,
}: {
  title: string;
  sub?: ReactNode;
  subLines?: string[];
  sticker?: { src: string; alt?: string };
}) {
  return (
    <div className={`page-hero${sticker ? " has-sticker" : ""}`}>
      <h1>{title}</h1>
      {subLines ? (
        <p>
          {subLines.map((line, i) => (
            <span key={i} className="sub-line">
              {line}
            </span>
          ))}
        </p>
      ) : sub ? (
        <p>{sub}</p>
      ) : null}
      {sticker ? (
        <picture>
          {/* 移动端贴纸隐藏：用空源命中 picture，避免仍下载原图（2026-11-17 审查建议） */}
          <source media="(max-width: 760px)" srcSet="data:," />
          <img
            className="page-hero-sticker"
            src={sticker.src}
            alt={sticker.alt ?? ""}
            aria-hidden="true"
          />
        </picture>
      ) : null}
    </div>
  );
}
