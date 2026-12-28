import struct, sys
# Temporary: where the orange pet is in a 32 or 24 bit BMP, in pixels.
b = open(sys.argv[1], 'rb').read()
off, = struct.unpack_from('<I', b, 10); w, h, _, bpp = struct.unpack_from('<iiHH', b, 18)
n = bpp // 8; row = (w * n + 3) // 4 * 4; xs = []; ys = []
for y in range(0, abs(h) * 88 // 100, 2):
    r = y if h < 0 else abs(h) - 1 - y
    for x in range(0, w, 2):
        B, G, R = b[off + r * row + x * n:off + r * row + x * n + 3]
        if abs(R - 240) < 14 and abs(G - 180) < 14 and abs(B - 69) < 30: xs.append(x); ys.append(y)
xs.sort(); ys.sort()
print(*( (xs[len(xs)//2], ys[len(ys)//2], len(xs)) if len(xs) > 40 else ('none', len(xs), 0)))
