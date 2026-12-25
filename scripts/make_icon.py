#!/usr/bin/env python3
"""scripts/make_icon.py — Furatto Korea Food Map 런처 아이콘(512×512) 생성

파스텔 핑크 → 스카이 그라데이션 위에 도시락(벤토) + 맛집 핀 배지.
실제 크기(512)로 그리면 가장자리가 계단져 보이므로 4배(2048)로 그린 뒤 LANCZOS 로 줄인다.

    python3 scripts/make_icon.py            → assets/icon.png
    python3 scripts/make_icon.py --preview  → tmp/furatto_icon_preview/ 에 원형·스퀘어클 마스크 미리보기도 저장

필요: pillow, numpy
"""
import math
import os
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "assets", "icon.png")
PREVIEW_DIR = os.path.join(ROOT, "..", "..", "..", "tmp", "furatto_icon_preview")

SIZE = 512
SS = 4
W = SIZE * SS


def s(v):
    return int(round(v * SS))


def rgba(hex_color, a=255):
    hex_color = hex_color.lstrip("#")
    return (int(hex_color[0:2], 16), int(hex_color[2:4], 16), int(hex_color[4:6], 16), a)


def make_background():
    """대각선 파스텔 그라데이션(핑크 → 스카이) + 은은한 흰빛 글로우"""
    yy, xx = np.mgrid[0:W, 0:W].astype(np.float32) / (W - 1)
    t = np.clip((xx + yy) / 2.0, 0, 1)
    t = t * t * (3 - 2 * t)  # smoothstep
    c0 = np.array([0xFF, 0xD2, 0xE0], dtype=np.float32)  # pastel pink
    c1 = np.array([0xB6, 0xE2, 0xFB], dtype=np.float32)  # pastel sky
    rgb = c0[None, None, :] * (1 - t[..., None]) + c1[None, None, :] * t[..., None]

    # 가운데 위쪽 은은한 흰 글로우
    cx, cy, r = 0.5, 0.42, 0.62
    d = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / r
    glow = np.clip(1 - d, 0, 1) ** 2 * 0.34
    rgb = rgb * (1 - glow[..., None]) + 255.0 * glow[..., None]

    arr = np.zeros((W, W, 4), dtype=np.uint8)
    arr[..., :3] = np.clip(rgb + 0.5, 0, 255).astype(np.uint8)
    arr[..., 3] = 255
    return Image.fromarray(arr, "RGBA")


def star(draw, cx, cy, r, fill, waist=0.30, rot=-math.pi / 2):
    pts = []
    for i in range(8):
        rr = r if i % 2 == 0 else r * waist
        a = rot + i * math.pi / 4
        pts.append((s(cx + rr * math.cos(a)), s(cy + rr * math.sin(a))))
    draw.polygon(pts, fill=fill)


def pin_parts(cx, cy, r, tip_y):
    """핀 = 원 + 아래로 모아지는 쐐기(살짝 둥근 끝)"""
    return (cx, cy, r), tip_y


def draw_pin(layer, cx, cy, r, tip_y, fill, round_tip=None):
    d = ImageDraw.Draw(layer)
    d.ellipse([s(cx - r), s(cy - r), s(cx + r), s(cy + r)], fill=fill)
    half = r * 0.88
    d.polygon([(s(cx - half), s(cy + r * 0.42)), (s(cx + half), s(cy + r * 0.42)), (s(cx), s(tip_y))], fill=fill)
    rt = round_tip if round_tip is not None else r * 0.16
    d.ellipse([s(cx - rt), s(tip_y - rt), s(cx + rt), s(tip_y + rt)], fill=fill)


def build():
    img = make_background()

    # ── 은은한 반투명 원 장식 ────────────────────────────────────────────
    deco = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    dd = ImageDraw.Draw(deco)
    dd.ellipse([s(352), s(18), s(492), s(158)], fill=(255, 255, 255, 42))
    dd.ellipse([s(28), s(396), s(116), s(484)], fill=(255, 255, 255, 36))
    img = Image.alpha_composite(img, deco)

    # ── 도시락 그림자 ───────────────────────────────────────────────────
    shadow = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    sd = ImageDraw.Draw(shadow)
    sd.rounded_rectangle([s(104), s(140), s(408), s(388)], radius=s(58), fill=(120, 78, 104, 92))
    shadow = shadow.filter(ImageFilter.GaussianBlur(s(13)))
    img = Image.alpha_composite(img, shadow)

    # ── 도시락 본체(흰색) ────────────────────────────────────────────────
    box = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    bd = ImageDraw.Draw(box)
    bd.rounded_rectangle([s(104), s(124), s(408), s(372)], radius=s(58), fill=rgba("#FFFFFF"))

    # 왼쪽 칸 — 밥(크림 화이트) + 우메보시(핑크)
    bd.rounded_rectangle([s(122), s(142), s(258), s(354)], radius=s(34), fill=rgba("#FFF7F1"))
    # 밥알 톤 살짝
    for gx, gy, gr in [(152, 178, 4.2), (196, 162, 3.6), (228, 196, 4.0), (150, 318, 3.8), (222, 326, 4.0), (190, 208, 3.2)]:
        bd.ellipse([s(gx - gr), s(gy - gr), s(gx + gr), s(gy + gr)], fill=(236, 222, 212, 150))
    # 우메보시
    bd.ellipse([s(190 - 22), s(254 - 22), s(190 + 22), s(254 + 22)], fill=rgba("#FF6F8C"))
    bd.ellipse([s(181), s(243), s(191), s(250)], fill=(255, 255, 255, 120))

    # 오른쪽 위 칸 — 파스텔 핑크 + 깨
    bd.rounded_rectangle([s(270), s(142), s(390), s(242)], radius=s(30), fill=rgba("#FFB3C9"))
    for gx, gy, gr in [(298, 176, 5.4), (340, 168, 4.6), (334, 208, 5.2), (364, 190, 4.0)]:
        bd.ellipse([s(gx - gr), s(gy - gr), s(gx + gr), s(gy + gr)], fill=(255, 255, 255, 215))

    # 오른쪽 아래 칸 — 파스텔 스카이 + 계란말이
    bd.rounded_rectangle([s(270), s(254), s(390), s(354)], radius=s(30), fill=rgba("#A5DBF7"))
    bd.rounded_rectangle([s(285), s(286), s(375), s(327)], radius=s(13), fill=rgba("#FFE08C"))
    bd.rounded_rectangle([s(297), s(295), s(337), s(302)], radius=s(3.5), fill=(255, 255, 255, 135))
    for gx, gy, gr in [(352, 270, 4.6), (366, 338, 4.0)]:
        bd.ellipse([s(gx - gr), s(gy - gr), s(gx + gr), s(gy + gr)], fill=(255, 255, 255, 200))

    # 도시락 살짝 들어올린 하이라이트(윗면)
    bd.rounded_rectangle([s(126), s(136), s(386), s(140)], radius=s(2), fill=(255, 255, 255, 0))
    img = Image.alpha_composite(img, box)

    # ── 맛집 핀 배지 (오른쪽 아래, 흰 테두리 + 코랄) ──────────────────────
    px, py, pr, tip = 392.0, 336.0, 47.0, 434.0
    pin = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    # 핀 그림자
    psh = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    draw_pin(psh, px + 2, py + 8, pr * 1.0 + 6, tip + 8, (110, 60, 80, 80), round_tip=pr * 0.10 + 6)
    psh = psh.filter(ImageFilter.GaussianBlur(s(7)))
    img = Image.alpha_composite(img, psh)
    # 흰 테두리(스티커처럼) — 코랄 핀보다 사방 6px 넓게, 끝도 같은 중심으로 둥글게
    draw_pin(pin, px, py, pr * 1.0 + 6, tip, (255, 255, 255, 255), round_tip=pr * 0.10 + 6)
    # 코랄 핀
    draw_pin(pin, px, py, pr, tip, rgba("#FF5A5F"), round_tip=pr * 0.10)
    # 핀 안쪽 흰 원 + 스카이 점
    pd = ImageDraw.Draw(pin)
    pd.ellipse([s(px - 23), s(py - 23), s(px + 23), s(py + 23)], fill=(255, 255, 255, 255))
    pd.ellipse([s(px - 10), s(py - 10), s(px + 10), s(py + 10)], fill=rgba("#7CCBF2"))
    img = Image.alpha_composite(img, pin)

    # ── 반짝이 ───────────────────────────────────────────────────────────
    sp = Image.new("RGBA", (W, W), (0, 0, 0, 0))
    spd = ImageDraw.Draw(sp)
    star(spd, 110, 96, 17, (255, 255, 255, 235))
    star(spd, 442, 150, 11, (255, 255, 255, 225))
    star(spd, 74, 292, 9, (255, 255, 255, 210))
    star(spd, 320, 78, 8, (255, 255, 255, 205))
    img = Image.alpha_composite(img, sp)

    return img.resize((SIZE, SIZE), Image.LANCZOS)


def previews(icon):
    os.makedirs(PREVIEW_DIR, exist_ok=True)
    icon.save(OUT)
    print("saved", OUT, icon.size)

    # 원형 마스크(적응형 아이콘 런처) / 스퀘어클 마스크 미리보기 + 스몰 사이즈(96/64/48)
    for name, radius_ratio in (("circle", None), ("squircle", 0.30)):
        n = SIZE * 2
        big = Image.new("RGBA", (n, n), (245, 245, 245, 255))
        ic = icon.resize((n, n), Image.LANCZOS)
        mask = Image.new("L", (n, n), 0)
        md = ImageDraw.Draw(mask)
        if radius_ratio is None:
            md.ellipse([0, 0, n - 1, n - 1], fill=255)
        else:
            md.rounded_rectangle([0, 0, n - 1, n - 1], radius=int(n * radius_ratio), fill=255)
        big.paste(ic, (0, 0), mask)
        big.save(os.path.join(PREVIEW_DIR, f"{name}_512.png"))

    sheet = Image.new("RGBA", (SIZE + 360, SIZE + 40), (250, 250, 250, 255))
    sheet.paste(icon, (20, 20))
    x = SIZE + 40
    for px in (144, 96, 64, 48):
        sm = icon.resize((px, px), Image.LANCZOS)
        sheet.paste(sm, (x, 40))
        x += px + 14
    sheet.save(os.path.join(PREVIEW_DIR, "sheet.png"))
    print("previews →", PREVIEW_DIR)


if __name__ == "__main__":
    ic = build()
    if "--preview" in sys.argv:
        previews(ic)
    else:
        os.makedirs(os.path.dirname(OUT), exist_ok=True)
        ic.save(OUT)
        print("saved", OUT, ic.size)
