#!/usr/bin/env python3
"""Paints the app icon (a small glowing spiral galaxy) into resources/icon.png.
Uses only Python's standard library. Run: python3 scripts/make-icon.py"""
import math, random, struct, zlib, os

S = 256
px = [[[0.0, 0.0, 0.0, 0.0] for _ in range(S)] for _ in range(S)]

def add(x, y, r, g, b, a):
    if 0 <= x < S and 0 <= y < S:
        p = px[y][x]; p[0] += r * a; p[1] += g * a; p[2] += b * a; p[3] += a

def glow(cx, cy, radius, color, strength):
    r0 = int(radius * 3)
    for y in range(int(cy) - r0, int(cy) + r0 + 1):
        for x in range(int(cx) - r0, int(cx) + r0 + 1):
            d2 = ((x - cx) ** 2 + (y - cy) ** 2) / (radius * radius)
            add(x, y, *color, strength * math.exp(-d2))

random.seed(4)
c = S / 2
arms = [(0.48, 0.72, 1.0), (1.0, 0.56, 0.75), (0.54, 1.0, 0.78), (1.0, 0.82, 0.48)]
for ai, color in enumerate(arms):
    base = ai * math.pi / 2
    for i in range(260):
        t = i / 260
        r = 10 + t * 100
        th = base + math.log(r / 10 + 1) * 1.6
        jitter = random.gauss(0, 3 + t * 6)
        x = c + math.cos(th) * r + math.cos(th + math.pi / 2) * jitter
        y = c + math.sin(th) * r * 0.82 + math.sin(th + math.pi / 2) * jitter
        glow(x, y, 1.3 + random.random() * 1.2, color, 0.55 + random.random() * 0.4)
glow(c, c, 30, (1.0, 0.85, 0.65), 0.55)
glow(c, c, 10, (1.0, 0.95, 0.9), 1.0)

# Dark rounded-square background, stars on top.
rows = []
for y in range(S):
    row = bytearray([0])
    for x in range(S):
        dx = max(abs(x - c + 0.5) - (c - 40), 0); dy = max(abs(y - c + 0.5) - (c - 40), 0)
        inside = math.hypot(dx, dy) <= 34
        p = px[y][x]
        bg = (6, 8, 20)
        col = [min(255, int(bg[k] + 255 * min(1.0, p[k]))) for k in range(3)]
        row += bytes(col + [255 if inside else 0])
    rows.append(bytes(row))
raw = b''.join(rows)

def chunk(tag, data):
    return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

out = os.path.join(os.path.dirname(__file__), '..', 'resources', 'icon.png')
with open(out, 'wb') as f:
    f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', S, S, 8, 6, 0, 0, 0))
            + chunk(b'IDAT', zlib.compress(raw, 9)) + chunk(b'IEND', b''))
print('wrote', os.path.normpath(out))
