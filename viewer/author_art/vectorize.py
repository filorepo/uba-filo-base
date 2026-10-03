"""Trace source_png/*.png into transparent, path-only SVG portraits.

Requires Pillow, NumPy and OpenCV. Run from the repository root.
"""
from pathlib import Path
from PIL import Image
import cv2
import numpy as np

ART = Path(__file__).resolve().parent
DEST = ART.parent / 'static' / 'author_avatars'
DEST.mkdir(parents=True, exist_ok=True)
for source in sorted((ART / 'source_png').glob('*.png')):
    image = Image.open(source).convert('RGBA')
    image.thumbnail((600, 600), Image.Resampling.LANCZOS)
    rgb = Image.new('RGB', image.size, (255, 255, 255))
    rgb.paste(image, mask=image.getchannel('A'))
    smooth = Image.fromarray(cv2.medianBlur(np.array(rgb), 5))
    palette = smooth.quantize(colors=40, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    labels = np.array(palette, dtype=np.uint8)
    alpha = np.array(image.getchannel('A'))
    colors = palette.getpalette()
    parts = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{image.width}" height="{image.height}" viewBox="0 0 {image.width} {image.height}" role="img" aria-label="Retrato ilustrado de filósofo">']
    silhouette, _ = cv2.findContours(np.where(alpha > 110, 255, 0).astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    for contour in silhouette:
        if cv2.contourArea(contour) < 10:
            continue
        poly = cv2.approxPolyDP(contour, 0.5, True).reshape(-1, 2)
        parts.append('<path fill="#211c1b" d="M' + ' '.join(f'{x},{y}' for x, y in poly) + 'Z"/>')
    for idx in np.unique(labels[alpha > 110]):
        mask = np.where((labels == idx) & (alpha > 110), 255, 0).astype(np.uint8)
        contours, _ = cv2.findContours(mask, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
        paths = []
        for contour in contours:
            if abs(cv2.contourArea(contour)) < 4:
                continue
            poly = cv2.approxPolyDP(contour, 0.65, True).reshape(-1, 2)
            if len(poly) >= 3:
                paths.append('M' + ' '.join(f'{x},{y}' for x, y in poly) + 'Z')
        if paths:
            color = f'#{colors[idx*3]:02x}{colors[idx*3+1]:02x}{colors[idx*3+2]:02x}'
            parts.append(f'<path fill="{color}" fill-rule="evenodd" d="{" ".join(paths)}"/>')
    parts.append('</svg>')
    (DEST / f'{source.stem}.svg').write_text(''.join(parts))
    print(source.stem)
