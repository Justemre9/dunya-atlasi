import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Globe, { type GlobeMethods } from "react-globe.gl";
import * as THREE from "three";
import { createEarthMaterial } from "../lib/earthMaterial";
import type { Lang } from "../lib/i18n";
import { subsolarPoint } from "../lib/sun";
import type { CountryFeature, CountryMeta, RegionFeature } from "../lib/types";

interface Props {
  features: CountryFeature[];
  meta: Record<string, CountryMeta>;
  visited: Set<string>;
  wished: Set<string>;
  selected: string | null;
  onSelect: (code: string | null) => void;
  regions: RegionFeature[];
  region: string | null;
  onSelectRegion: (code: string | null) => void;
  width: number;
  height: number;
  lowPower: boolean;
  reduceMotion: boolean;
  dayNight: boolean;
  lang: Lang;
}

/** Keskin yıldızlar: ekran pikseli boyutunda yumuşak noktalar (dokuya gömülü yıldızlardan çok daha net) */
function createStars(count: number, pixelRatio: number) {
  let seed = 1337;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pos = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const color = new Float32Array(count * 3);
  const R = 30000;
  for (let i = 0; i < count; i++) {
    const u = rnd() * 2 - 1;
    const th = rnd() * Math.PI * 2;
    const r = Math.sqrt(1 - u * u);
    pos.set([R * r * Math.cos(th), R * u, R * r * Math.sin(th)], i * 3);
    const m = rnd();
    size[i] = 1.3 + Math.pow(m, 10) * 3.6 + rnd() * 0.7;
    const b = 0.55 + Math.pow(rnd(), 2) * 0.45;
    const tint = rnd();
    const c = tint < 0.15 ? [0.75, 0.85, 1] : tint > 0.9 ? [1, 0.88, 0.75] : [1, 1, 1];
    color.set([c[0] * b, c[1] * b, c[2] * b], i * 3);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("starSize", new THREE.BufferAttribute(size, 1));
  geo.setAttribute("starColor", new THREE.BufferAttribute(color, 3));
  const mat = new THREE.ShaderMaterial({
    uniforms: { dpr: { value: pixelRatio } },
    vertexShader: `
      attribute float starSize;
      attribute vec3 starColor;
      uniform float dpr;
      varying vec3 vColor;
      void main() {
        vColor = starColor;
        gl_PointSize = starSize * dpr;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      varying vec3 vColor;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        float a = smoothstep(0.5, 0.0, d);
        gl_FragColor = vec4(vColor * a, a);
      }`,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

/** Bir poligonun kabaca merkezi (meta'da koordinat yoksa) */
function centerOf(f: CountryFeature): [number, number] {
  const g = f.geometry;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
  let best: number[][] = [];
  for (const poly of polys) if (poly[0].length > best.length) best = poly[0];
  let minX = 180, maxX = -180, minY = 90, maxY = -90;
  for (const [x, y] of best) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  return [(minY + maxY) / 2, (minX + maxX) / 2];
}

type AnyFeature = CountryFeature | RegionFeature;
const isRegion = (f: AnyFeature): f is RegionFeature => "cc" in f.properties;
const codeOf = (obj: object) => (obj as AnyFeature).properties.code;

function GlobeViewInner({ features, meta, visited, wished, selected, onSelect, regions, region, onSelectRegion, width, height, lowPower, reduceMotion, dayNight, lang }: Props) {
  const ref = useRef<GlobeMethods | undefined>(undefined);
  const [hovered, setHovered] = useState<string | null>(null);
  const byCode = useMemo(() => new Map(features.filter((f) => f.properties.code).map((f) => [f.properties.code!, f])), [features]);

  // Gece-gündüz kabuğu (bir kez oluşturulur)
  const material = useMemo(
    () =>
      createEarthMaterial({
        day: lowPower ? "textures/earth-2k.jpg" : "textures/earth.jpg",
        night: lowPower ? "textures/night-2k.jpg" : "textures/night.jpg",
        water: "textures/water.jpg",
      }),
    [lowPower],
  );

  // Güneşin konumunu her dakika güncelle
  const updateSun = useCallback(() => {
    const g = ref.current;
    if (!g) return;
    const s = subsolarPoint();
    const c = g.getCoords(s.lat, s.lng, 0);
    (material.uniforms.sunDir.value as THREE.Vector3).set(c.x, c.y, c.z).normalize();
  }, [material]);

  useEffect(() => {
    const id = window.setInterval(updateSun, 60000);
    return () => window.clearInterval(id);
  }, [updateSun]);

  // Gece-gündüz aç/kapa: yumuşak geçiş
  useEffect(() => {
    const u = material.uniforms.dayNight;
    const target = dayNight ? 1 : 0;
    if (reduceMotion) {
      u.value = target;
      return;
    }
    let raf = 0;
    const from = u.value as number;
    const start = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / 900);
      u.value = from + (target - from) * (1 - Math.pow(1 - k, 3));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [dayNight, material, reduceMotion]);

  const onReady = useCallback(() => {
    const g = ref.current;
    if (!g) return;
    const ratio = Math.min(window.devicePixelRatio || 1, lowPower ? 1.25 : 1.75);
    g.renderer().setPixelRatio(ratio);
    const scene = g.scene();
    if (!scene.getObjectByName("stars")) {
      const stars = createStars(lowPower ? 4500 : 9000, ratio);
      stars.name = "stars";
      scene.add(stars);
    }
    const controls = g.controls();
    controls.autoRotate = !reduceMotion;
    controls.autoRotateSpeed = 0.3;
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.rotateSpeed = 0.6;
    controls.zoomSpeed = 0.8;
    controls.minDistance = 125;
    controls.maxDistance = 600;
    g.pointOfView({ lat: 25, lng: 30, altitude: 2.4 }, 0);
    updateSun();
  }, [reduceMotion, lowPower, updateSun]);

  // Seçilen ülkeye yumuşak uçuş
  useEffect(() => {
    const g = ref.current;
    if (!g) return;
    const controls = g.controls();
    if (!selected) {
      controls.autoRotate = !reduceMotion;
      return;
    }
    controls.autoRotate = false;
    if (region) return; // şehir seçiliyse kamera şehre gider
    const m = meta[selected];
    const f = byCode.get(selected);
    const [lat, lng] = m?.latlng ?? (f ? centerOf(f) : [0, 0]);
    const area = m?.area ?? 500000;
    const altitude = area > 5e6 ? 1.9 : area > 1e6 ? 1.5 : area > 2e5 ? 1.15 : 0.9;
    g.pointOfView({ lat, lng, altitude }, reduceMotion ? 0 : 1400);
  }, [selected, meta, byCode, reduceMotion, region]);

  // Seçilen şehre yakınlaş
  const regionByCode = useMemo(() => new Map(regions.map((r) => [r.properties.code, r])), [regions]);
  useEffect(() => {
    const g = ref.current;
    const r = region ? regionByCode.get(region) : undefined;
    if (!g || !r || r.properties.lat == null || r.properties.lng == null) return;
    const altitude = Math.min(1.3, Math.max(0.3, r.properties.span * 0.045));
    g.pointOfView({ lat: r.properties.lat, lng: r.properties.lng, altitude }, reduceMotion ? 0 : 1100);
  }, [region, regionByCode, reduceMotion]);

  // İl sınırları kamera uçuşu bittikten sonra eklenir: uçuş sırasında geometri kurulmaz, takılma olmaz
  const [shownRegions, setShownRegions] = useState<RegionFeature[]>([]);
  const flightEnd = useRef(0);
  useEffect(() => {
    flightEnd.current = performance.now() + (reduceMotion ? 0 : 1450);
  }, [selected, reduceMotion]);
  useEffect(() => {
    if (!regions.length) {
      setShownRegions([]);
      return;
    }
    const wait = Math.max(0, flightEnd.current - performance.now());
    const id = window.setTimeout(() => setShownRegions(regions), wait);
    return () => window.clearTimeout(id);
  }, [regions]);

  // Seçili ülkenin yerine il/eyalet sınırları
  const polygons = useMemo<AnyFeature[]>(() => {
    const cc = shownRegions[0]?.properties.cc;
    return cc && cc === selected ? [...features.filter((f) => f.properties.code !== cc), ...shownRegions] : features;
  }, [features, shownRegions, selected]);

  // Sadece renk değişir; yükseklik yalnızca seçimde değişir (daha akıcı)
  const cap = useCallback(
    (obj: object) => {
      const f = obj as AnyFeature;
      const code = f.properties.code;
      if (isRegion(f)) {
        if (code === region) return "rgba(255, 205, 120, 0.55)";
        if (code === hovered) return "rgba(255, 230, 180, 0.32)";
        return "rgba(255, 205, 120, 0.10)";
      }
      if (code && code === selected) return "rgba(255, 205, 120, 0.40)";
      if (code && code === hovered) return "rgba(255, 255, 255, 0.20)";
      if (code && visited.has(code)) return "rgba(74, 222, 128, 0.30)";
      if (code && wished.has(code)) return "rgba(251, 113, 133, 0.30)";
      return "rgba(0, 0, 0, 0)";
    },
    [selected, hovered, visited, wished, region],
  );
  const stroke = useCallback(
    (obj: object) => {
      const f = obj as AnyFeature;
      const code = f.properties.code;
      if (isRegion(f)) return code === region ? "rgba(255, 236, 190, 1)" : "rgba(255, 214, 140, 0.65)";
      if (code && code === selected) return "rgba(255, 214, 140, 0.95)";
      if (code && visited.has(code)) return "rgba(134, 239, 172, 0.75)";
      if (code && wished.has(code)) return "rgba(253, 164, 175, 0.8)";
      return "rgba(255, 255, 255, 0.22)";
    },
    [selected, visited, wished, region],
  );
  const altitude = useCallback(
    (obj: object) => {
      const f = obj as AnyFeature;
      if (isRegion(f)) return f.properties.code === region ? 0.024 : 0.014;
      return f.properties.code === selected ? 0.02 : 0.005;
    },
    [selected, region],
  );
  const label = useCallback(
    (obj: object) => {
      const f = obj as AnyFeature;
      if (isRegion(f)) {
        const n = f.properties[lang].replace(/[<>&]/g, "");
        return `<div class="globe-label">${n}</div>`;
      }
      const code = f.properties.code;
      const m = code ? meta[code] : undefined;
      if (!m) return "";
      const tick = visited.has(m.code) ? ' <span style="color:#86efac">✓</span>' : wished.has(m.code) ? ' <span style="color:#fda4af">♥</span>' : "";
      return `<div class="globe-label">${m.flag} ${m.names[lang]}${tick}</div>`;
    },
    [meta, visited, wished, lang],
  );
  const curvature = useCallback(
    (obj: object) => {
      const f = obj as AnyFeature;
      if (isRegion(f)) return Math.min(lowPower ? 6 : 4, Math.max(1, f.properties.span / 3));
      // Türkiye'nin şekli kaba çözünürlükte üçgen hatası veriyor; sadece ona ince çözünürlük
      return f.properties.code === "TR" ? 3 : lowPower ? 8 : 5;
    },
    [lowPower],
  );
  const touch = typeof window !== "undefined" && window.matchMedia("(hover: none)").matches;

  return (
    <Globe
      ref={ref}
      width={width}
      height={height}
      backgroundColor="#000005"
      backgroundImageUrl="textures/sky.jpg"
      globeMaterial={material}
      showAtmosphere
      atmosphereColor="#7fb8ff"
      atmosphereAltitude={0.16}
      animateIn={!reduceMotion}
      rendererConfig={{ antialias: !lowPower, alpha: false, powerPreference: "high-performance" }}
      onGlobeReady={onReady}
      polygonsData={polygons}
      polygonCapColor={cap}
      polygonSideColor={() => "rgba(255,255,255,0.03)"}
      polygonStrokeColor={stroke}
      polygonAltitude={altitude}
      polygonCapCurvatureResolution={curvature}
      polygonLabel={touch ? undefined : label}
      polygonsTransitionDuration={reduceMotion ? 0 : 400}
      onPolygonHover={touch ? undefined : (obj) => setHovered(obj ? codeOf(obj) : null)}
      onPolygonClick={(obj) => {
        const f = obj as AnyFeature;
        if (isRegion(f)) return onSelectRegion(f.properties.code === region ? null : f.properties.code);
        const code = f.properties.code;
        if (code && meta[code]) onSelect(code);
      }}
      onGlobeClick={() => onSelect(null)}
    />
  );
}

export const GlobeView = memo(GlobeViewInner);
