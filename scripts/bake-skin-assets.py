"""烤 App 用的季节底图（2x = 780x1688，竖屏）。

设计台里那几张底图是用 CSS 叠出来的（照片 + 渐变薄纱 + 底色），App 里没有
渐变库，也不该为一个背景再装一个原生依赖，所以这里把三层合成一张 JPEG：
`底色 × 照片(半透) × 竖渐变薄纱`，和设计稿的观感一致。

来源：
- 冬天 / 期末 / 中秋：`soyo-design/assets/photos/p18.jpg`（树，CC0，Ted Moravec）
- 开学 / 期中：`soyo-design/assets/a-start.jpg`、`a-mid.jpg`（烤好的柔光 + 光尘）
- 元旦：`soyo-design/assets/a-newyear.jpg`（重雪）

用法：python scripts/bake-skin-assets.py
输出：assets/skins/skin-*.jpg
"""

import os

import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DESIGN = os.path.join(os.path.dirname(HERE), "soyo-design", "assets")
OUT = os.path.join(HERE, "assets", "skins")
os.makedirs(OUT, exist_ok=True)

W, H = 780, 1688
BASE = "#E8EEF4"


def hex2rgb(value):
    value = value.lstrip("#")
    return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))


# 设计稿里的三停薄纱：上淡、中间稍透、底部再压一点，让正文永远读得清
VEILS = {
    # 冬天：冷白偏蓝，和树影的冷调合得上（设计台 week.html 用的就是这套）
    "winter": dict(photo=0.72, stops=[(0.00, (248, 251, 254, 0.60)), (0.40, (244, 248, 252, 0.52)), (1.00, (238, 244, 250, 0.72))]),
    # 期末：同一棵树，换成暖香槟色的薄纱，和「期末」的气质对上
    "final": dict(photo=0.70, stops=[(0.00, (251, 244, 234, 0.62)), (0.42, (246, 236, 222, 0.56)), (1.00, (239, 231, 220, 0.76))]),
    # 中秋：暖黄
    "midautumn": dict(photo=0.76, stops=[(0.00, (253, 242, 216, 0.66)), (0.44, (250, 238, 216, 0.58)), (1.00, (244, 235, 219, 0.74))]),
}


def cover_portrait(img):
    """把任意比例的图裁成 390:844 的竖图：横向居中，纵向焦点放在 45% 处（树的枝干在那儿）。"""
    ratio = 390 / 844
    w, h = img.size
    crop_w = min(w, h * ratio)
    crop_h = crop_w / ratio
    x0 = (w - crop_w) / 2
    y0 = min(max(0, h * 0.45 - crop_h / 2), h - crop_h)
    return img.crop((round(x0), round(y0), round(x0 + crop_w), round(y0 + crop_h))).resize((W, H), Image.LANCZOS)


def veil_layer(stops):
    """竖渐变薄纱：每个停靠点一个 alpha，按位置插值成 RGBA 层。"""
    pos = np.array([s[0] for s in stops])
    rgba = np.array([[r, g, b, a * 255] for _, (r, g, b, a) in stops], dtype=np.float32)
    y = np.linspace(0, 1, H)
    out = np.zeros((H, 4), dtype=np.float32)
    for c in range(4):
        out[:, c] = np.interp(y, pos, rgba[:, c])
    return Image.fromarray(np.repeat(out[:, None, :], W, axis=1).astype(np.uint8), "RGBA")


def bake(photo_path, spec, name):
    base = Image.new("RGB", (W, H), hex2rgb(BASE))
    photo = cover_portrait(Image.open(photo_path).convert("RGB"))
    base = Image.blend(base, photo, spec["photo"])
    out = Image.alpha_composite(base.convert("RGBA"), veil_layer(spec["stops"])).convert("RGB")
    path = os.path.join(OUT, f"skin-{name}.jpg")
    out.save(path, quality=82, optimize=True, progressive=True)
    print(f"skin-{name}.jpg  {os.path.getsize(path) // 1024} KB")


def copy_plain(src, name):
    img = Image.open(src).convert("RGB")
    if img.size != (W, H):
        img = img.resize((W, H), Image.LANCZOS)
    path = os.path.join(OUT, f"skin-{name}.jpg")
    img.save(path, quality=82, optimize=True, progressive=True)
    print(f"skin-{name}.jpg  {os.path.getsize(path) // 1024} KB")


TREE = os.path.join(DESIGN, "photos", "p18.jpg")
for key, spec in VEILS.items():
    bake(TREE, spec, key)
copy_plain(os.path.join(DESIGN, "a-start.jpg"), "start")
copy_plain(os.path.join(DESIGN, "a-mid.jpg"), "mid")
copy_plain(os.path.join(DESIGN, "a-newyear.jpg"), "newyear")
print("done")
