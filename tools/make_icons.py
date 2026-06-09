#!/usr/bin/env python3
"""Generate Kirill's Game Lab PWA icons (no external libs).

Building-blocks motif (gender-neutral, non-scary) on a mint gradient — ties the
whole suite together. Full-bleed opaque so iOS rounds the corners itself and the
content stays inside the maskable safe zone. Anti-aliased via signed-distance fns.
"""
import zlib, struct, math, os

OUT = os.path.join(os.path.dirname(__file__), "..", "icons")

# ---- palette (mirrors assets/kb-shared.css) ----
BG_TOP = (0x3F, 0xE9, 0xC0)
BG_BOT = (0x12, 0xB5, 0x92)
BRICKS = [
    # (color, studs)
    ((0xFF, 0xC9, 0x3C)),  # yellow  (bottom)
    ((0x4F, 0xB7, 0xFF)),  # blue    (top-left)
    ((0xFF, 0x8A, 0x65)),  # coral   (top-right)
]
STUD = (255, 255, 255)


def lerp(a, b, t):
    return a + (b - a) * t


def mix(c1, c2, t):
    return tuple(lerp(c1[i], c2[i], t) for i in range(3))


def over(dst, src, a):
    """src over dst with coverage a (0..1). dst/src are RGB tuples, returns RGB."""
    return tuple(src[i] * a + dst[i] * (1 - a) for i in range(3))


def sd_round_rect(px, py, cx, cy, hw, hh, r):
    qx = abs(px - cx) - (hw - r)
    qy = abs(py - cy) - (hh - r)
    ax, ay = max(qx, 0.0), max(qy, 0.0)
    return math.hypot(ax, ay) + min(max(qx, qy), 0.0) - r


def sd_circle(px, py, cx, cy, r):
    return math.hypot(px - cx, py - cy) - r


def coverage(sd):
    # 1px anti-aliasing band
    return max(0.0, min(1.0, 0.5 - sd))


def write_png(path, w, h, rgb_rows):
    def chunk(typ, data):
        return (struct.pack(">I", len(data)) + typ + data +
                struct.pack(">I", zlib.crc32(typ + data) & 0xffffffff))
    raw = bytearray()
    for row in rgb_rows:
        raw.append(0)               # filter type 0
        raw += row
    sig = b"\x89PNG\r\n\x1a\n"
    ihdr = struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)  # 8-bit RGB
    idat = zlib.compress(bytes(raw), 9)
    with open(path, "wb") as f:
        f.write(sig + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b""))


def render(N):
    m = 0.20 * N                    # margin → content inside maskable safe zone
    CW = N - 2 * m
    rad = 0.06 * CW
    # bottom brick (yellow): wide
    bw, bh = 0.90 * CW, 0.30 * CW
    bx, by = N / 2, m + CW - bh / 2 - 0.02 * CW
    bottom = (bx, by, bw / 2, bh / 2, rad)
    # top bricks
    tw, th = 0.42 * CW, 0.30 * CW
    ty = by - bh / 2 - th / 2 - 0.03 * CW
    left = (bx - 0.24 * CW, ty, tw / 2, th / 2, rad)
    right = (bx + 0.24 * CW, ty, tw / 2, th / 2, rad)
    layout = [(bottom, BRICKS[0]), (left, BRICKS[1]), (right, BRICKS[2])]

    def studs_for(rect):
        cx, cy, hw, hh, _ = rect
        sr = 0.045 * CW
        sy = cy - hh - sr * 0.15
        return [(cx - hw * 0.45, sy, sr), (cx + hw * 0.45, sy, sr)]

    rows = []
    for y in range(N):
        row = bytearray()
        py = y + 0.5
        for x in range(N):
            px = x + 0.5
            # gradient background (full bleed, opaque)
            col = mix(BG_TOP, BG_BOT, y / (N - 1))
            # bricks
            for rect, color in layout:
                cv = coverage(sd_round_rect(px, py, *rect))
                if cv > 0:
                    col = over(col, color, cv)
                    # subtle top sheen on each brick
                    cx, cy, hw, hh, r = rect
                    sheen = coverage(sd_round_rect(px, py, cx, cy - hh * 0.5, hw * 0.92, hh * 0.22, r)) * 0.12
                    if sheen > 0:
                        col = over(col, (255, 255, 255), sheen * cv)
                # studs
                for (sx, sy, sr) in studs_for(rect):
                    sc = coverage(sd_circle(px, py, sx, sy, sr))
                    if sc > 0:
                        col = over(col, STUD, sc * 0.92)
            row += bytes(int(round(max(0, min(255, c)))) for c in col)
        rows.append(row)
    return rows


def main():
    os.makedirs(OUT, exist_ok=True)
    for N in (180, 192, 512):
        write_png(os.path.join(OUT, f"icon-{N}.png"), N, N, render(N))
        print("wrote", f"icons/icon-{N}.png")


if __name__ == "__main__":
    main()
