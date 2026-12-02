"use client";
import Image from "next/image";
import { useEffect, useState } from "react";

export type HeroSlide = { imageUrl: string; alt: string };

// 首页 Hero 右侧轮播：固定 3:2 容器、object-cover 居中裁切，5 秒自动轮播，悬停暂停。
export default function HeroCarousel({ slides }: { slides: HeroSlide[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const count = slides.length;
  useEffect(() => {
    setReducedMotion(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);
  useEffect(() => {
    if (count <= 1 || paused || reducedMotion) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % count), 5000);
    return () => clearInterval(t);
  }, [count, paused, reducedMotion]);
  if (count === 0) return null;
  const prev = () => setIndex((i) => (i - 1 + count) % count);
  const next = () => setIndex((i) => (i + 1) % count);
  return (
    <div
      className="hero-carousel"
      role="region"
      aria-roledescription="carousel"
      aria-label="首页轮播"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {slides.map((s, i) => (
        <div
          key={s.imageUrl}
          className={`hc-slide${i === index ? " active" : ""}`}
          aria-hidden={i !== index}
        >
          <Image
            src={s.imageUrl}
            alt={s.alt || "首页轮播图"}
            fill
            sizes="(max-width: 760px) 100vw, 430px"
            priority={i === 0}
          />
        </div>
      ))}
      {count > 1 && (
        <>
          <button type="button" className="hc-arrow left" onClick={prev} aria-label="上一张">
            ‹
          </button>
          <button type="button" className="hc-arrow right" onClick={next} aria-label="下一张">
            ›
          </button>
          <div className="hc-dots">
            {slides.map((s, i) => (
              <button
                key={s.imageUrl}
                type="button"
                className={`hc-dot${i === index ? " active" : ""}`}
                onClick={() => setIndex(i)}
                aria-label={`第 ${i + 1} 张`}
                aria-current={i === index}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
