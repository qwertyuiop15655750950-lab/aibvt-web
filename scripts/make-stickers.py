#!/usr/bin/env python3
"""绿幕抠图 + 白描边贴纸（2026-11-10，副页 PageHero 贴纸）。

输入：public/stickers/raw/media-generation-sticker-<slug>-*.png（绿幕全身照）
输出：public/stickers/<slug>.png（透明底、白描边、裁边、高度 1000px）
      /tmp/sticker-preview-<slug>.png（红底预览，用于目视检查）

绿幕判定：G>90 且 G-R>45 且 G-B>25（六张实测背景绿均满足，人物服饰均不满足）。
白描边：mask 外扩 10px；边缘 1px 内缩去绿边 + 轻微羽化。
"""
import glob
import os
import sys

import numpy as np
from PIL import Image, ImageFilter

RAW_DIR = os.path.expanduser("~/workspace/aibvt/stickers-raw")
OUT_DIR = os.path.expanduser("~/workspace/aibvt/app/public/stickers")
SLUGS = ["announcements", "courses", "creators", "influencers", "jobs", "recruits"]
OUTLINE_PX = 10
TRIM_PAD = 14
OUT_H = 1000


def process(slug: str) -> str:
    paths = sorted(glob.glob(os.path.join(RAW_DIR, f"*sticker-{slug}-*.png")))
    assert paths, f"no raw image for {slug}"
    src = paths[0]
    im = Image.open(src).convert("RGB")
    a = np.asarray(im).astype(np.int16)
    r, g, b = a[:, :, 0], a[:, :, 1], a[:, :, 2]
    green = (g > 90) & ((g - r) > 45) & ((g - b) > 25)
    person = ~green
    # 去孤立噪点：3x3 中值（MinFilter 后 MaxFilter 近似开运算）
    m = Image.fromarray((person * 255).astype(np.uint8))
    m = m.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.MaxFilter(3))
    person = np.asarray(m) > 127
    # 内缩 1px 去绿边
    m = Image.fromarray((person * 255).astype(np.uint8)).filter(ImageFilter.MinFilter(3))
    core = np.asarray(m) > 127
    # 白描边：外扩
    outline = Image.fromarray((core * 255).astype(np.uint8)).filter(
        ImageFilter.MaxFilter(OUTLINE_PX * 2 + 1)
    )
    outline = np.asarray(outline) > 127
    # 羽化人物边缘
    alpha_person = (
        Image.fromarray((core * 255).astype(np.uint8))
        .filter(ImageFilter.GaussianBlur(1.5))
        .point(lambda v: v)
    )
    alpha_person = np.asarray(alpha_person).astype(np.float32) / 255.0
    alpha_outline = (
        Image.fromarray((outline * 255).astype(np.uint8))
        .filter(ImageFilter.GaussianBlur(1.0))
        .point(lambda v: v)
    )
    alpha_outline = np.asarray(alpha_outline).astype(np.float32) / 255.0

    h, w = core.shape
    rgba = np.zeros((h, w, 4), dtype=np.uint8)
    # 白色描边层
    rgba[:, :, 0] = 255
    rgba[:, :, 1] = 255
    rgba[:, :, 2] = 255
    rgba[:, :, 3] = (alpha_outline * 255).astype(np.uint8)
    # 人物层盖在上面
    rgb = np.asarray(im)
    ap = alpha_person[:, :, None]
    rgba[:, :, 0:3] = (rgb * ap + 255 * (1 - ap)).astype(np.uint8)
    rgba[:, :, 3] = (np.maximum(alpha_person, alpha_outline) * 255).astype(np.uint8)

    out = Image.fromarray(rgba, "RGBA")
    # 裁边（含描边），留边
    ys, xs = np.where(np.asarray(out)[:, :, 3] > 10)
    x0, x1 = max(0, xs.min() - TRIM_PAD), min(w, xs.max() + TRIM_PAD + 1)
    y0, y1 = max(0, ys.min() - TRIM_PAD), min(h, ys.max() + TRIM_PAD + 1)
    out = out.crop((x0, y0, x1, y1))
    ow, oh = out.size
    nw = round(ow * OUT_H / oh)
    out = out.resize((nw, OUT_H), Image.LANCZOS)
    dest = os.path.join(OUT_DIR, f"{slug}.png")
    out.save(dest, optimize=True)
    # 红底预览（模拟 PageHero：1200x300 红卡，贴纸右侧、上下突破）
    prev = Image.new("RGB", (1200, 420), (255, 255, 255))
    from PIL import ImageDraw

    card = Image.new("RGB", (1160, 300), (255, 36, 66))
    mask = Image.new("L", (1160, 300), 0)
    d = ImageDraw.Draw(mask)
    d.rounded_rectangle([0, 0, 1159, 299], radius=24, fill=255)
    prev.paste(card, (20, 60), mask)
    st = out.copy()
    st_h = 380
    st = st.resize((round(st.width * st_h / st.height), st_h), Image.LANCZOS)
    prev.paste(st, (1200 - 40 - st.width, 20), st)
    prev.save(f"/tmp/sticker-preview-{slug}.png")
    print(f"{slug}: raw {im.size} -> sticker {out.size} {os.path.getsize(dest)//1024}KB")
    return dest


if __name__ == "__main__":
    os.makedirs(OUT_DIR, exist_ok=True)
    for slug in (sys.argv[1:] or SLUGS):
        process(slug)
