"""Gerçekçi gökyüzü dokusu (eşdikdörtgen, 4096x2048): Samanyolu ışıması ve yıldız tozu.
Tek tek yıldızlar sahnede keskin noktalar olarak ayrıca çizilir (GlobeView).
Tamamen prosedürel üretilir, dış kaynak kullanılmaz.  Çalıştır: python3 scripts/make-sky.py
"""
import numpy as np
import cv2

W, H = 4096, 2048
rng = np.random.default_rng(7)


def seamless_noise(octaves):
    """Yatayda dikişsiz fraktal gürültü (0..1)"""
    acc = np.zeros((H, W), np.float32)
    amp_sum = 0.0
    for size, amp in octaves:
        h = max(2, size // 2)
        small = rng.random((h, size)).astype(np.float32)
        tiled = np.concatenate([small, small, small], axis=1)
        big = cv2.resize(tiled, (W * 3, H), interpolation=cv2.INTER_CUBIC)[:, W : 2 * W]
        acc += big * amp
        amp_sum += amp
    acc /= amp_sum
    return (acc - acc.min()) / (acc.max() - acc.min())


# Her pikselin yön vektörü
lon = (np.arange(W, dtype=np.float32) + 0.5) / W * 2 * np.pi - np.pi
lat = np.pi / 2 - (np.arange(H, dtype=np.float32) + 0.5) / H * np.pi
LON, LAT = np.meshgrid(lon, lat)
X = np.cos(LAT) * np.cos(LON)
Y = np.cos(LAT) * np.sin(LON)
Z = np.sin(LAT)

# Samanyolu düzlemi (eğik bir büyük çember) ve galaksi merkezi yönü
normal = np.array([0.35, -0.55, 0.76], np.float32)
normal /= np.linalg.norm(normal)
d = X * normal[0] + Y * normal[1] + Z * normal[2]
center = np.array([0.8, 0.45, 0.0], np.float32)
center -= normal * center.dot(normal)
center /= np.linalg.norm(center)
toward_center = np.clip(X * center[0] + Y * center[1] + Z * center[2], -1, 1)

n1 = seamless_noise([(16, 1.0), (48, 0.6), (160, 0.35), (520, 0.2)])
n2 = seamless_noise([(24, 1.0), (90, 0.7), (300, 0.4), (900, 0.25)])

width = 0.16 + 0.10 * (toward_center * 0.5 + 0.5)
band = np.exp(-((d / width) ** 2))
glow = band * (0.35 + 0.9 * n1 ** 1.6) * (0.55 + 0.6 * (toward_center * 0.5 + 0.5) ** 2)
dust = np.exp(-((d / (width * 0.28)) ** 2)) * np.clip(n2 * 1.6 - 0.45, 0, 1)
glow = np.clip(glow * (1 - 0.85 * dust), 0, None)

# Renkler: merkeze doğru sıcak, kenarlarda soğuk
warm = np.array([0.95, 0.80, 0.62], np.float32)
cool = np.array([0.55, 0.65, 0.95], np.float32)
t = (toward_center * 0.5 + 0.5)[..., None]
col = (cool * (1 - t) + warm * t) * glow[..., None] * 0.55

# Çok hafif arka plan nebula tonu
neb = seamless_noise([(6, 1.0), (20, 0.5)])
col += np.stack([neb * 0.010, neb * 0.006, neb * 0.018], -1)

# Samanyolu içinde ince yıldız tozu
grain = rng.random((H, W)).astype(np.float32) ** 18
col += (cv2.GaussianBlur(grain, (0, 0), 0.6) * band * 0.18)[..., None] * np.array([1.0, 0.97, 0.92], np.float32)
img = (np.clip(col, 0, 1) * 255).astype(np.uint8)
img = cv2.cvtColor(img, cv2.COLOR_RGB2BGR)

# Yıldızlar: Samanyolu üzerinde daha yoğun
stars = np.zeros((H, W, 3), np.uint8)
bright_layer = np.zeros((H // 4, W // 4, 3), np.uint8)
count = 1  # tek yıldızlar artık WebGL noktaları olarak çiziliyor
ys = rng.random(count * 3)
lat_s = np.arcsin(ys * 2 - 1)  # küre üzerinde düzgün dağılım
lon_s = rng.random(count * 3) * 2 * np.pi - np.pi
xs = np.cos(lat_s) * np.cos(lon_s)
yy = np.cos(lat_s) * np.sin(lon_s)
zs = np.sin(lat_s)
dens = 0.35 + 1.6 * np.exp(-(((xs * normal[0] + yy * normal[1] + zs * normal[2]) / 0.22) ** 2))
keep = rng.random(count * 3) < dens / dens.max()
lat_s, lon_s = lat_s[keep][:count], lon_s[keep][:count]
px = ((lon_s + np.pi) / (2 * np.pi) * W).astype(int) % W
py = ((np.pi / 2 - lat_s) / np.pi * H).astype(int).clip(0, H - 1)
mag = rng.pareto(2.2, len(px))
tint = rng.random(len(px))
for x, y, m, tt in list(zip(px, py, mag, tint))[:0]:
    b = min(255, int(40 + m * 70))
    c = (255, int(220 + 30 * tt), int(200 + 50 * tt)) if tt > 0.75 else ((int(230 + 25 * tt), 225, 255) if tt < 0.2 else (255, 255, 255))
    c = tuple(int(v * b / 255) for v in c)
    r = 2 if m > 6 else 1
    if r == 1 and m < 0.6:
        stars[y, x] = np.maximum(stars[y, x], c)
    else:
        cv2.circle(stars, (int(x), int(y)), r, c, -1, cv2.LINE_AA)
    if m > 9.0:
        cv2.circle(bright_layer, (int(x) // 4, int(y) // 4), 2, c, -1, cv2.LINE_AA)

halo = cv2.GaussianBlur(bright_layer, (0, 0), 2.5)
halo = cv2.resize(halo, (W, H), interpolation=cv2.INTER_LINEAR)
img = cv2.add(img, stars)
img = cv2.addWeighted(img, 1.0, halo, 0.45, 0)

cv2.imwrite("public/textures/sky.jpg", img, [cv2.IMWRITE_JPEG_QUALITY, 80, cv2.IMWRITE_JPEG_PROGRESSIVE, 1])
cv2.imwrite("/tmp/sky-preview.jpg", cv2.resize(img, (1600, 800), interpolation=cv2.INTER_AREA))
print("sky.jpg hazır")
