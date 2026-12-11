"""Build the hex theater map from Natural Earth (public domain) data. Run once; the output is committed.

    python -I scripts/build_map.py <NE1_HR_LC_SR_W.tif> <ne_10m_admin_0_countries.geojson>

Inputs (download them yourself, outside the repo):
  * https://naciscdn.org/naturalearth/10m/raster/NE1_HR_LC_SR_W.zip  (shaded relief, 21600 x 10800, plate carree)
  * https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson
Output: the MAP_HEX block inside docs/assets/js/04-charts.js (between the <map-hex> markers).

A pointy-top hex grid (circumradius R px, plate carree at PPD px per degree) covers lon 100.0-110.6 E,
lat 8.0-23.6 N. A hex belongs to a country when at least 3 of 7 sample points (its center and 6 points halfway to
its corners) fall inside that country's real outline (Vietnam wins ties), so thin coasts and the narrow center
survive. Vietnam's hexes carry their terrain color (mean relief color of the samples) and their band (0-7, north to
south, by latitude; band 3/4 meet at the true 17th parallel). Laos is split at 18.3 N; Cambodia is one region.
Requires Pillow.
"""
import json
import math
import re
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
LON0, LON1, LAT0, LAT1 = 100.0, 110.6, 8.0, 23.6
PPD = 60
R = 7.0  # hex circumradius in px (0.117 deg); flat-to-flat width = sqrt(3) * R
BAND_EDGES = [21.3, 20.0, 18.6, 17.0, 14.5, 12.0, 10.4]  # band i is north of edge i (17.0 = the 17th parallel)
LAOS_SPLIT = 18.3
COUNTRIES = {"Vietnam": "vn", "Laos": "la", "Cambodia": "kh"}


def to_px(lon, lat):
    return ((lon - LON0) * PPD, (LAT1 - lat) * PPD)


def simplify(points, tol):
    if len(points) < 3:
        return points
    (x0, y0), (x1, y1) = points[0], points[-1]
    dx, dy = x1 - x0, y1 - y0
    norm = math.hypot(dx, dy) or 1e-9
    best, idx = 0.0, 0
    for i in range(1, len(points) - 1):
        x, y = points[i]
        d = abs(dy * x - dx * y + x1 * y0 - y1 * x0) / norm
        if d > best:
            best, idx = d, i
    if best <= tol:
        return [points[0], points[-1]]
    return simplify(points[: idx + 1], tol)[:-1] + simplify(points[idx:], tol)


def rings(feature):
    g = feature["geometry"]
    polys = g["coordinates"] if g["type"] == "MultiPolygon" else [g["coordinates"]]
    out = []
    for poly in polys:
        pts = [to_px(lon, lat) for lon, lat in poly[0]]
        mid = len(pts) // 2  # a closed ring starts and ends on the same point: simplify each half
        ring = simplify(pts[: mid + 1], 0.25)[:-1] + simplify(pts[mid:], 0.25)
        xs, ys = [p[0] for p in ring], [p[1] for p in ring]
        out.append((ring, (min(xs), min(ys), max(xs), max(ys))))
    return out


def inside(x, y, rs):
    hit = False
    for ring, (x0, y0, x1, y1) in rs:
        if x < x0 or x > x1 or y < y0 or y > y1:
            continue
        j = len(ring) - 1
        for i in range(len(ring)):
            xi, yi = ring[i]
            xj, yj = ring[j]
            if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
                hit = not hit
            j = i
    return hit


def main():
    tif, geo = Path(sys.argv[1]), Path(sys.argv[2])
    Image.MAX_IMAGE_PIXELS = None
    with Image.open(tif) as im:
        box = (int((LON0 + 180) * PPD), int((90 - LAT1) * PPD), int((LON1 + 180) * PPD), int((90 - LAT0) * PPD))
        relief = im.crop(box).convert("RGB")
    w, h = relief.size
    data = json.loads(geo.read_text(encoding="utf-8"))
    shapes = {code: rings(f) for f in data["features"] for name, code in COUNTRIES.items() if f["properties"]["ADMIN"] == name}

    dx, dy = math.sqrt(3) * R, 1.5 * R
    cols, rows = int(w / dx) + 1, int(h / dy) + 1
    samples = [(0.0, 0.0)] + [(0.5 * R * math.cos(math.radians(60 * k - 30)), 0.5 * R * math.sin(math.radians(60 * k - 30)))
                              for k in range(6)]
    vn, la_up, la_lo, kh = [], [], [], []
    for row in range(rows):
        for col in range(cols):
            cx, cy = dx * (col + 0.5 * (row & 1)), dy * row
            if cx > w or cy > h:
                continue
            counts = {code: 0 for code in shapes}
            for sx, sy in samples:
                for code, rs in shapes.items():
                    if inside(cx + sx, cy + sy, rs):
                        counts[code] += 1
                        break
            code = max(counts, key=lambda c: (counts[c], c == "vn"))
            if counts[code] < 3:
                continue
            lat = LAT1 - cy / PPD
            if code == "vn":
                band = sum(1 for e in BAND_EDGES if lat < e)
                pix = [relief.getpixel((min(w - 1, max(0, int(cx + sx))), min(h - 1, max(0, int(cy + sy))))) for sx, sy in samples]
                rgb = tuple(sum(p[i] for p in pix) // len(pix) for i in range(3))
                vn.append([col, row, band, "%02x%02x%02x" % rgb])
            elif code == "la":
                (la_up if lat >= LAOS_SPLIT else la_lo).append([col, row])
            else:
                kh.append([col, row])
    hexdata = {"w": w, "h": h, "r": R, "lon0": LON0, "lat1": LAT1, "ppd": PPD, "edges": BAND_EDGES,
               "vn": vn, "laos_upper": la_up, "laos_lower": la_lo, "cambodia": kh}
    js_path = ROOT / "docs" / "assets" / "js" / "04-charts.js"
    js = js_path.read_text(encoding="utf-8")
    block = ("  // <map-hex> generated by scripts/build_map.py from Natural Earth (public domain); do not edit by hand.\n"
             f"  const MAP_HEX = {json.dumps(hexdata, separators=(',', ':'))};\n  // </map-hex>")
    js, n = re.subn(r"  // <map-hex>.*?// </map-hex>", lambda m: block, js, flags=re.S)
    if n != 1:
        raise SystemExit("could not find the <map-hex> markers in 04-charts.js")
    js_path.write_text(js, encoding="utf-8", newline="")
    print(f"hexes: vietnam {len(vn)}, laos {len(la_up) + len(la_lo)}, cambodia {len(kh)}; block {len(block) // 1024} KB")


if __name__ == "__main__":
    main()
