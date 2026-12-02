from html.parser import HTMLParser
from html import escape
from pathlib import Path
import re, urllib.request
from PIL import Image, ImageDraw

ROOT = Path(r"C:\Users\pc\Documents\deepseek-harness\default-workspace")
SOURCE = ROOT / r".tmp\stitch_ui_20261120\stitch_ui"
MINI = ROOT / r"aibvt\aibvt-full-20261117\app\miniprogram"
CSS = (ROOT / r".tmp\stitch-convert\tailwind.css").read_text(encoding="utf-8")
MAP = {
    "01": "index",
    "02": "influencers",
    "03": "influencer-detail",
    "04": "courses",
    "05": "course-detail",
    "06": "lesson",
    "07": "recruits",
    "08": "recruit-detail",
    "09": "mine",
    "10": "roles",
    "11": "verification",
    "12": "teacher",
    "13": "teacher-publish",
    "14": "enterprise",
    "15": "agent",
    "16": "admin-lite",
    "17": "messages",
    "18": "settings",
}
LINK = {
    "01": "/pages/index/index",
    "02": "/pages/influencers/influencers",
    "03": "/pages/influencer-detail/influencer-detail",
    "04": "/pages/courses/courses",
    "05": "/pages/course-detail/course-detail?id=demo",
    "06": "/pages/lesson/lesson",
    "07": "/pages/recruits/recruits",
    "08": "/pages/recruit-detail/recruit-detail",
    "09": "/pages/mine/mine",
    "10": "/pages/roles/roles",
    "11": "/pages/verification/verification",
    "12": "/pages/teacher/teacher",
    "13": "/pages/teacher-publish/teacher-publish",
    "14": "/pages/enterprise/enterprise",
    "15": "/pages/agent/agent",
    "16": "/pages/admin-lite/admin-lite",
    "17": "/pages/messages/messages",
    "18": "/pages/settings/settings",
}

classes = set()
for source in SOURCE.glob("*/code.html"):
    text = source.read_text(encoding="utf-8")
    for value in re.findall(r'class="([^"]+)"', text):
        classes.update(value.split())
CLASS_MAP = {name: f"tw{i}" for i, name in enumerate(sorted(classes))}


def image_ok(path):
    try:
        with Image.open(path) as image:
            image.verify()
        return True
    except Exception:
        return False


def placeholder(path, page, index, avatar=False):
    size = (640, 640) if avatar else (1200, 675)
    palette = [
        ("#FFF1F3", "#F43F5E"),
        ("#FFF7ED", "#FF6B4A"),
        ("#F5F3FF", "#8B5CF6"),
        ("#EFF6FF", "#3B82F6"),
    ]
    bg, accent = palette[(int(page) + index) % len(palette)]
    image = Image.new("RGB", size, bg)
    draw = ImageDraw.Draw(image)
    w, h = size
    draw.rounded_rectangle(
        (w * 0.12, h * 0.16, w * 0.88, h * 0.84),
        radius=int(min(w, h) * 0.08),
        fill="#FFFFFF",
        outline=accent,
        width=max(4, w // 180),
    )
    if avatar:
        draw.ellipse((w * 0.35, h * 0.24, w * 0.65, h * 0.54), fill=accent)
        draw.rounded_rectangle(
            (w * 0.25, h * 0.58, w * 0.75, h * 0.82), radius=w // 10, fill=accent
        )
    else:
        draw.ellipse(
            (w * 0.42, h * 0.27, w * 0.58, h * 0.55),
            outline=accent,
            width=max(8, w // 90),
        )
        draw.polygon(
            [(w * 0.49, h * 0.34), (w * 0.49, h * 0.48), (w * 0.58, h * 0.41)],
            fill=accent,
        )
        draw.rounded_rectangle(
            (w * 0.27, h * 0.65, w * 0.73, h * 0.7), radius=h // 50, fill=accent
        )
    image.save(path, "JPEG", quality=88, optimize=True)


def css_escape(name):
    return "".join(ch if (ch.isalnum() or ch in "_-") else "\\" + ch for ch in name)


def safe_css(css):
    for name in sorted(CLASS_MAP, key=len, reverse=True):
        css = css.replace("." + css_escape(name), "." + CLASS_MAP[name])
    css = re.sub(r"[^{}]*:(?:hover|focus|active)[^{}]*\{[^{}]*\}", "", css)
    css = re.sub(r"[^{}]*\\[^{}]*\{[^{}]*\}", "", css)
    css = re.sub(
        r"([^{}]+)\{([^{}]*)\}",
        lambda m: ""
        if any(x in m.group(1) for x in (":", ">", "~", "["))
        else m.group(0),
        css,
    )
    return css


def units(css):
    # Stitch 按 CSS 像素设计；保留 px 才能在 390px 画布上 1:1，不再擅自换算为 rpx。
    css = re.sub(r"(-?\d*\.?\d+)rem", lambda m: f"{float(m.group(1)) * 16:g}px", css)
    return css.replace(
        "font-family:Noto Sans SC,sans-serif",
        'font-family:"PingFang SC","Microsoft YaHei",sans-serif',
    )


ICONS = {
    "arrow_back_ios_new": "‹",
    "expand_more": "⌄",
    "arrow_back": "‹",
    "arrow_forward": "→",
    "assignment_ind": "▣",
    "assignment_turned_in": "✓",
    "auto_awesome": "✦",
    "badge": "▣",
    "business_center": "▰",
    "chevron_left": "‹",
    "chevron_right": "›",
    "edit": "✎",
    "edit_note": "✎",
    "favorite": "♡",
    "filter_list": "☷",
    "group": "♙",
    "handshake": "◇",
    "home": "⌂",
    "menu": "☰",
    "menu_book": "▤",
    "notifications": "♢",
    "person": "○",
    "play_arrow": "▶",
    "search": "⌕",
    "settings": "⚙",
    "verified": "✓",
    "workspaces": "◇",
}


class Node:
    def __init__(self, tag="root", attrs=None, parent=None):
        self.tag, self.attrs, self.parent, self.children = (
            tag,
            dict(attrs or []),
            parent,
            [],
        )


class Parser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.root = Node()
        self.cur = self.root
        self.skip = 0

    def handle_starttag(self, tag, attrs):
        if tag == "link":
            return
        if tag in ("script", "style"):
            self.skip += 1
            return
        if self.skip:
            return
        n = Node(tag, attrs, self.cur)
        self.cur.children.append(n)
        if tag not in ("img", "input", "meta", "br", "hr"):
            self.cur = n

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        self.handle_endtag(tag)

    def handle_endtag(self, tag):
        if tag in ("script", "style"):
            self.skip = max(0, self.skip - 1)
            return
        if self.skip:
            return
        p = self.cur
        while p is not self.root and p.tag != tag:
            p = p.parent
        if p is not self.root:
            self.cur = p.parent

    def handle_data(self, data):
        if not self.skip and data.strip():
            self.cur.children.append(data)


def find(node, tag):
    if node.tag == tag:
        return node
    for c in node.children:
        if isinstance(c, Node):
            r = find(c, tag)
            if r:
                return r


def href_to_route(href):
    m = re.search(r"(?:^|/)(\d{2})(?:-|/)", href or "")
    return LINK.get(m.group(1), "/pages/index/index") if m else "/pages/index/index"


def node_text(node):
    if isinstance(node, str):
        return node
    return "".join(node_text(c) for c in node.children)


def render(node, page, asset_dir, counter):
    if isinstance(node, str):
        return escape(re.sub(r"\s+", " ", node))
    if node.tag == "button" and node_text(node).strip() == "切换未登录态":
        return ""
    if node.tag in ("nav",):
        return ""
    if node.tag == "svg":
        cls = " ".join(CLASS_MAP.get(x, x) for x in node.attrs.get("class", "").split())
        return (
            f'<image class="{escape(cls, quote=True)}" src="/assets/stitch/01-hero.png" mode="aspectFit"></image>'
            if page == "01"
            else ""
        )
    original_classes = node.attrs.get("class", "").split()
    if "material-symbols-outlined" in original_classes:
        name = "".join(c for c in node.children if isinstance(c, str)).strip()
        cls = " ".join(CLASS_MAP.get(x, x) for x in original_classes)
        return f'<text class="{escape(cls, quote=True)} stitch-symbol">{escape(name)}</text>'
    tag = {
        "img": "image",
        "input": "input",
        "textarea": "textarea",
        "button": "button",
        "a": "navigator",
    }.get(node.tag, "view")
    if "overflow-x-auto" in original_classes:
        tag = "scroll-view"
    attrs = []
    cls = " ".join(CLASS_MAP.get(x, x) for x in original_classes)
    if node.tag == "header":
        cls = (cls + " stitch-header").strip()
    if page in ("01", "09") and node.tag == "header":
        attrs.append('style="padding-top:{{navTop}}px!important"')
    if page in ("01", "09") and node.parent and node.parent.tag == "header":
        center = ";justify-content:center" if page == "09" else ""
        attrs.append(
            f'style="height:{{{{navHeight}}}}px;padding-left:{{{{navReserve}}}}px;padding-right:{{{{navReserve}}}}px{center}"'
        )
    if (
        page == "09"
        and node.parent
        and node.parent.parent
        and node.parent.parent.tag == "header"
        and not node_text(node).strip()
    ):
        attrs.append('style="display:none"')
    if (
        page not in ("02", "04")
        and "overflow-x-auto" in original_classes
        and any(isinstance(c, Node) and c.tag == "button" for c in node.children)
    ):
        cls = (cls + " stitch-filter").strip()
    if (
        page in ("02", "04")
        and "overflow-x-auto" in original_classes
        and any(isinstance(c, Node) and c.tag == "button" for c in node.children)
    ):
        cls = (cls + " stitch-original-filter").strip()
    if (
        page == "02"
        and "overflow-x-auto" in original_classes
        and any(isinstance(c, Node) and c.tag == "button" for c in node.children)
    ):
        cls = (cls + " stitch-talent-filter").strip()
    if (
        page == "04"
        and "overflow-x-auto" in original_classes
        and "账号基础" in node_text(node)
    ):
        cls = (cls + " stitch-course-categories").strip()
    if (
        page == "01"
        and "overflow-x-auto" in original_classes
        and "美妆种草图文结构拆解" in node_text(node)
    ):
        cls = (cls + " stitch-recommendations").strip()
    if page in ("02", "04"):
        if node.tag == "button" and "min-h-[32px]" in original_classes:
            attrs.append(
                'style="margin:0;width:auto;padding-top:0;padding-bottom:0;display:inline-flex;align-items:center;justify-content:center;white-space:nowrap"'
            )
    if node.tag == "footer" and "left-1/2" in original_classes:
        attrs.append(
            'style="left:0;right:0;transform:none;width:auto;padding-left:16px;padding-right:16px;padding-bottom:calc(8px + env(safe-area-inset-bottom))"'
        )
    if cls:
        attrs.append(f'class="{escape(cls, quote=True)}"')
    if tag == "scroll-view":
        attrs.extend(
            ['scroll-x="true"', 'enable-flex="true"', 'show-scrollbar="false"']
        )
    if tag == "navigator":
        route = href_to_route(node.attrs.get("href", ""))
        attrs.append(f'url="{route}"')
        if route in [LINK["01"], LINK["02"], LINK["04"], LINK["07"], LINK["09"]]:
            attrs.append('open-type="switchTab"')
    if tag == "image":
        src = node.attrs.get("src", "")
        if src.startswith("http"):
            name = f"{page}-{counter[0]}.jpg"
            counter[0] += 1
            dest = asset_dir / name
            if not dest.exists():
                try:
                    with urllib.request.urlopen(src, timeout=4) as response:
                        dest.write_bytes(response.read())
                except Exception:
                    pass
            if not image_ok(dest):
                placeholder(dest, page, counter[0], "rounded-full" in original_classes)
            src = f"/assets/stitch/{name}"
        attrs.extend([f'src="{escape(src, quote=True)}"', 'mode="aspectFill"'])
    if tag == "input":
        if node.attrs.get("placeholder"):
            attrs.append(
                f'placeholder="{escape(node.attrs["placeholder"], quote=True)}"'
            )
        return f"<input {' '.join(attrs)}/>"
    inner = "".join(render(c, page, asset_dir, counter) for c in node.children)
    return f"<{tag}{(' ' + ' '.join(attrs)) if attrs else ''}>{inner}</{tag}>"


def main():
    assets = MINI / "assets" / "stitch"
    assets.mkdir(parents=True, exist_ok=True)
    compact = CSS
    compact = compact.replace(
        ".max-w-\\[390px\\]{max-width:390px}", ".max-w-\\[390px\\]{max-width:none}"
    )
    outcss = (
        f'page{{overflow-x:hidden;background:#F7F7F9;color:#17171C;font-family:"PingFang SC","Microsoft YaHei",sans-serif}}view,text,image,navigator,button,input,textarea,scroll-view{{box-sizing:border-box}}image{{display:block}}button{{margin:0}}button::after{{border:0}}.stitch-header{{padding-top:44px!important}}.stitch-filter{{height:58px;white-space:nowrap}}.stitch-original-filter,.stitch-talent-filter{{height:36px;white-space:nowrap}}'
        + units(safe_css(compact))
    )
    for num, name in MAP.items():
        html = (SOURCE / num / "code.html").read_text(encoding="utf-8")
        p = Parser()
        p.feed(html)
        body = find(p.root, "body")
        page = MINI / "pages" / name
        page.mkdir(parents=True, exist_ok=True)
        content = "".join(
            render(c, num, assets, [0]) for c in body.children if isinstance(c, Node)
        )
        (page / f"{name}.wxml").write_text(content, encoding="utf-8")
        (page / f"{name}.wxss").write_text(outcss, encoding="utf-8")
        (page / f"{name}.json").write_text(
            '{"navigationStyle":"custom"}', encoding="utf-8"
        )
        js = page / f"{name}.js"
        if not js.exists():
            js.write_text("Page({})\n", encoding="utf-8")


if __name__ == "__main__":
    main()
