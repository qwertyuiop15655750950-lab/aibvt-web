"""Build a loopback-only visual acceptance copy, without touching production admin."""

from pathlib import Path
import html
import re
import zipfile
import urllib.request
import shutil

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / ".tmp" / "stitch-admin-preview"
PAGES = {
    1: "signup-audit/SignupAudit.html",
    2: "user-management/UserManagement.html",
    3: "content-creators/ContentCreators.html",
    4: "content-jobs/ContentJobs.html",
    5: "content-recruits/ContentRecruits.html",
    6: "identity-audit/IdentityAudit.html",
    7: "system-admin/SystemAdmin.html",
    8: "video-list/VideoList.html",
    9: "course-management/CourseManagement.html",
    10: "content-announcements/ContentAnnouncements.html",
    11: "content-banners/ContentBanners.html",
    12: "admin-dashboard/AdminDashboard.html",
    13: "video-upload/VideoUpload.html",
}
HASHES = {
    "announcements": 10,
    "banners": 11,
    "creators": 3,
    "jobs": 4,
    "recruits": 5,
    "users": 2,
    "identity-audit": 6,
    "signup-audit": 1,
    "logs": 7,
    "settings": 7,
    "todo-reviews": 6,
    "takedown-requests": 6,
}


def build(source):
    OUT.mkdir(parents=True, exist_ok=True)
    assets = OUT / "assets"
    assets.mkdir(exist_ok=True)
    for name in ["hongshu-business-school.png", "first-headmaster-black.jpg"]:
        shutil.copy2(ROOT / "public" / "logos" / name, assets / name)
    symbol_css = (
        urllib.request.urlopen(
            "https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght@400&display=block",
            timeout=30,
        )
        .read()
        .decode()
    )
    font_url = re.search(r"url\((https://[^)]+)\)", symbol_css).group(1)
    font = assets / "symbols.ttf"
    if not font.exists():
        font.write_bytes(urllib.request.urlopen(font_url, timeout=60).read())
    symbol_css = symbol_css.replace(font_url, "/assets/symbols.ttf")
    (assets / "symbols.css").write_text(symbol_css, encoding="utf-8")
    with zipfile.ZipFile(source) as archive:
        assert all(f"stitch_ui/_{i}/code.html" in archive.namelist() for i in PAGES)
        for number, target in PAGES.items():
            text = archive.read(f"stitch_ui/_{number}/code.html").decode("utf-8")
            brand = '<div class="flex items-center gap-gutter-sm"><div class="w-7 h-7 rounded bg-primary flex items-center justify-center text-on-primary font-headline text-title-md">薯</div><div class="flex flex-col"><span class="font-headline text-title-md text-on-surface leading-tight">红薯商书院</span><span class="font-label text-label-md text-on-surface-variant leading-tight">管理后台</span></div></div>'
            logos = '<div aria-label="红薯商书院与第一校长" style="display:flex;align-items:center;gap:12px;min-width:0"><img src="/assets/hongshu-business-school.png" alt="红薯商书院" style="width:108px;height:40px;object-fit:contain"><img src="/assets/first-headmaster-black.jpg" alt="第一校长" style="width:80px;height:36px;object-fit:contain"></div>'
            pattern = r'<div class="flex items-center gap-gutter-sm">\s*<div[^>]*>薯</div>\s*<div class="flex flex-col">\s*<span[^>]*>红薯商书院</span>\s*<span[^>]*>管理后台</span>\s*</div>\s*</div>'
            text, count = re.subn(pattern, lambda _: logos, text, count=1)
            assert count == 1, f"Brand block changed: {number}"
            text = re.sub(
                r'<link href="https://fonts.googleapis.com/css2\?family=Material[^>]+>',
                '<link rel="stylesheet" href="/assets/symbols.css">',
                text,
            )
            for fragment, destination in HASHES.items():
                text = text.replace(
                    f'href="#{fragment}"', f'href="/{PAGES[destination]}"'
                )
            # Keep every reference layout and interaction; only repair cross-page paths.
            for destination in PAGES.values():
                text = text.replace(
                    f'href="../{destination}"', f'href="/{destination}"'
                )
            text = text.replace(
                "</body>",
                '<div style="position:fixed;bottom:4px;left:4px;z-index:9999;background:#fff8e8;border:1px solid #e5d6af;padding:3px 8px;font:12px sans-serif;color:#704900">本地设计验收 · 演示数据 · 不连接生产</div></body>',
            )
            path = OUT / target
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding="utf-8")
    (OUT / "index.html").write_text(
        '<meta http-equiv="refresh" content="0;url=/admin-dashboard/AdminDashboard.html">',
        encoding="utf-8",
    )
    assert len(list(OUT.glob("*/*.html"))) == 13
    for page in OUT.glob("*/*.html"):
        for link in re.findall(
            r'href="(/[^"]+\.html)"', page.read_text(encoding="utf-8")
        ):
            assert (OUT / link.lstrip("/")).is_file(), link
    print(f"PASS: 13 pages and local navigation verified: {OUT}")


if __name__ == "__main__":
    import sys

    build(sys.argv[1])
