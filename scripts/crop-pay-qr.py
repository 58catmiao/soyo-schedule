"""把微信收款码截图裁成「只有一个二维码」的正方形。

输入的截图是整张「推荐使用微信支付」宣传图：外面一圈绿底、中间白卡片，
卡片里才是二维码，底下还挂着昵称。这里按像素找出二维码的深色范围：

- 只认接近纯黑的像素（三通道都 < 90），白色卡片和 #07C160 绿底都不算；
- 按行统计黑点密度，二维码那几百行密度远高于昵称文字，取最长的一段；
- 在该行段内按列再收一次范围，得到二维码的外框；
- 补成正方形并留 4% 静区——静区不够时扫码器会认不出来。

输出保持原始像素（不放大）：二维码本身只有几百像素，放大只会把模块边缘糊掉。

用法：python scripts/crop-pay-qr.py <源截图> [输出]
"""

import sys

import numpy as np
from PIL import Image

SRC = sys.argv[1]
DST = sys.argv[2] if len(sys.argv) > 2 else 'assets/pay-qr.png'

rgb = np.array(Image.open(SRC).convert('RGB')).astype(int)
mask = (rgb[:, :, 0] < 90) & (rgb[:, :, 1] < 90) & (rgb[:, :, 2] < 90)
h, w = mask.shape

# 行密度：二维码的行有 10%～40% 是黑模块，昵称那几行只有 2～3%
row_density = mask.sum(axis=1) / w
hot = row_density > 0.08

# 相邻的「热行」并成一段：二维码中间压着头像，会有几行被压到阈值以下，
# 不合并的话一段会被切成好几截。间隔 40 行以内都算同一段。
runs = []
start = None
for y in range(h + 1):
    if y < h and hot[y]:
        if start is None:
            start = y
    elif start is not None:
        runs.append([start, y - 1])
        start = None
merged = []
for run in runs:
    if merged and run[0] - merged[-1][1] <= 40:
        merged[-1][1] = run[1]
    else:
        merged.append(run)
# 二维码是图中最大的一块
length, top, bottom = max((b - a + 1, a, b) for a, b in merged)
if length == 0:
    raise SystemExit('没找到二维码区域，检查源图')

band = mask[top : bottom + 1, :]
col_hits = np.where(band.sum(axis=0) > 0)[0]
left, right = int(col_hits.min()), int(col_hits.max())

side = max(bottom - top + 1, right - left + 1)
# 静区：二维码规范要求四周留 4 个模块的白边，41 个模块的码大约就是边长的一成。
# 少留白会导致扫不出来（上一版手截的图就是底部被切掉、静区也不够，直接失效）。
pad = int(round(side * 0.10))
side += pad * 2
cx = (left + right) / 2
cy = (top + bottom) / 2
x0 = int(round(cx - side / 2))
y0 = int(round(cy - side / 2))

# 越界时贴边，并用白底补齐（源图四周是白卡片，补白不会引入杂色）
out = Image.new('RGB', (side, side), 'white')
crop = Image.open(SRC).convert('RGB').crop(
    (max(0, x0), max(0, y0), min(w, x0 + side), min(h, y0 + side))
)
out.paste(crop, (max(0, -x0), max(0, -y0)))
out.save(DST, 'PNG', optimize=True)

print(f'源图 {w}x{h} → 二维码 x{left}-{right} y{top}-{bottom}（{right-left+1}x{bottom-top+1}）')
print(f'正方形 {side}x{side} 静区 {pad}px → {DST}')
