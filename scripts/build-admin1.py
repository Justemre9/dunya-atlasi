"""İl / eyalet sınırlarını (Natural Earth admin-1, kamu malı) ülke başına küçük TopoJSON dosyalarına böler.

Kaynak: https://github.com/nvkelso/natural-earth-vector (geojson/ne_10m_admin_1_states_provinces.geojson)
Kullanım: python3 scripts/build-admin1.py /yol/admin1.geojson
Çıktı:   public/data/admin1/<ÜLKE>.json  (mapshaper ile sadeleştirilmiş)
"""
import json
import re
import subprocess
import sys
from collections import defaultdict
from pathlib import Path

src = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/ne/admin1.geojson")
out_dir = Path("public/data/admin1")
tmp = Path("/tmp/admin1-slim.geojson")

data = json.loads(src.read_text())
seen = defaultdict(set)
features = []
for f in data["features"]:
    p = f["properties"]
    cc = (p.get("iso_a2") or "").upper()
    if not re.fullmatch(r"[A-Z]{2}", cc) or cc == "-9":
        continue
    iso = (p.get("iso_3166_2") or "").upper()
    m = re.fullmatch(rf"{cc}-([A-Z0-9]{{1,10}})", iso)
    suffix = m.group(1) if m else str(p.get("ne_id") or p.get("diss_me") or len(seen[cc]))[-10:]
    code = f"{cc}-{suffix}"
    if code in seen[cc]:
        code = f"{cc}-{str(p.get('ne_id'))[-10:]}"
    seen[cc].add(code)
    name = p.get("name") or p.get("name_en") or code
    features.append({
        "type": "Feature",
        "geometry": f["geometry"],
        "properties": {
            "cc": cc,
            "code": code,
            "tr": p.get("name_tr") or name,
            "en": p.get("name_en") or name,
            "de": p.get("name_de") or p.get("name_en") or name,
            "qid": p.get("wikidataid") or None,
            "type": p.get("type_en") or "",
            "lat": round(p["latitude"], 4) if p.get("latitude") is not None else None,
            "lng": round(p["longitude"], 4) if p.get("longitude") is not None else None,
        },
    })

tmp.write_text(json.dumps({"type": "FeatureCollection", "features": features}))
out_dir.mkdir(parents=True, exist_ok=True)
for old in out_dir.glob("*.json"):
    old.unlink()

subprocess.run(
    [
        "npx", "mapshaper", str(tmp),
        "-simplify", "5%", "weighted", "keep-shapes",
        "-split", "cc",
        "-o", f"{out_dir}/", "format=topojson", "singles", "quantization=20000",
    ],
    check=True,
)

# mapshaper dosya adına katman adını ekleyebilir; ÜLKE.json olarak düzelt
for p in out_dir.glob("*.json"):
    m = re.search(r"([A-Z]{2})\.json$", p.name)
    if m and p.name != f"{m.group(1)}.json":
        p.rename(out_dir / f"{m.group(1)}.json")

total = sum(p.stat().st_size for p in out_dir.glob("*.json"))
print(f"{len(features)} bölge, {len(list(out_dir.glob('*.json')))} ülke dosyası, toplam {total/1e6:.1f} MB")
