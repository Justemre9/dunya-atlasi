import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import type { RegionFeature, RegionProps } from "./types";

const cache = new Map<string, Promise<RegionFeature[]>>();

function spanOf(f: RegionFeature): number {
  const g = f.geometry;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  let minX = 180, maxX = -180, minY = 90, maxY = -90;
  for (const poly of polys)
    for (const [x, y] of poly[0]) {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
  if (maxX < minX) return 1;
  const w = Math.min(maxX - minX, 60) * Math.cos((((minY + maxY) / 2) * Math.PI) / 180);
  return Math.hypot(w, maxY - minY);
}

/** Ülkenin il/eyalet sınırları (ilk seçimde indirilir, sonra önbellekte) */
export function loadRegions(cc: string): Promise<RegionFeature[]> {
  if (!/^[A-Z]{2}$/.test(cc)) return Promise.resolve([]);
  if (!cache.has(cc)) {
    const p = fetch(`data/admin1/${cc}.json`)
      .then((r) => (r.ok ? r.json() : null))
      .then((topo: Topology<Record<string, GeometryCollection<RegionProps>>> | null) => {
        if (!topo) return [];
        const key = Object.keys(topo.objects)[0];
        const list = feature(topo, topo.objects[key]).features as RegionFeature[];
        for (const f of list) f.properties.span = spanOf(f);
        return list.length > 1 ? list : []; // tek parçalı ülkelerde bölmeye gerek yok
      })
      .catch(() => {
        cache.delete(cc);
        return [];
      });
    cache.set(cc, p);
  }
  return cache.get(cc)!;
}
