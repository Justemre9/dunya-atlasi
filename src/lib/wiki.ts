/**
 * Vikipedi ve Wikidata'dan ülke bilgisi ve gezilecek yerler.
 * İçerik CC BY-SA (Vikipedi) / CC0 (Wikidata) lisanslıdır; sayfada kaynak gösterilir.
 */
import type { CountryMeta, RegionProps } from "./types";
import type { Lang } from "./i18n";

export interface WikiSummary {
  title: string;
  extract: string;
  url: string;
  image: string | null;
  lang: Lang;
}

export interface Place {
  id: string;
  name: string;
  description: string;
  image: string;
  url: string;
}

export interface CountryFacts {
  population: number | null;
  titles: Partial<Record<Lang, string>>;
}

const SPARQL = "https://query.wikidata.org/sparql";
const cache = new Map<string, Promise<unknown>>();

function cached<T>(key: string, fn: () => Promise<T>): Promise<T> {
  if (!cache.has(key)) {
    const p = fn().catch((e) => {
      cache.delete(key);
      throw e;
    });
    cache.set(key, p);
  }
  return cache.get(key) as Promise<T>;
}

type Binding = Record<string, { value: string } | undefined>;

async function sparql(query: string): Promise<Binding[]> {
  const res = await fetch(`${SPARQL}?format=json&query=${encodeURIComponent(query)}`, {
    headers: { Accept: "application/sparql-results+json" },
  });
  if (!res.ok) throw new Error("wikidata");
  const json = await res.json();
  return json.results.bindings as Binding[];
}

/** Ülke öğesini bulan SPARQL parçası (ISO kodu veya bilinen Wikidata kimliği) */
function countryClause(meta: CountryMeta) {
  if (meta.qid) return `BIND(wd:${meta.qid} AS ?country)`;
  const code = meta.code.replace(/[^A-Z]/g, "");
  return `?country wdt:P297 "${code}". FILTER NOT EXISTS { ?country wdt:P576 ?dissolved }`;
}

const titleFromUrl = (url?: string) => (url ? decodeURIComponent(url.split("/wiki/")[1] ?? "") : null);

export function getFacts(meta: CountryMeta): Promise<CountryFacts> {
  return cached(`facts:${meta.code}`, async () => {
    const rows = await sparql(`
      SELECT ?tr ?en ?de (MAX(?p) AS ?pop) WHERE {
        ${countryClause(meta)}
        OPTIONAL { ?country wdt:P1082 ?p }
        OPTIONAL { ?tr schema:about ?country; schema:isPartOf <https://tr.wikipedia.org/> }
        OPTIONAL { ?en schema:about ?country; schema:isPartOf <https://en.wikipedia.org/> }
        OPTIONAL { ?de schema:about ?country; schema:isPartOf <https://de.wikipedia.org/> }
      } GROUP BY ?tr ?en ?de ORDER BY DESC(?pop) LIMIT 1`);
    const r = rows[0] ?? {};
    const titles: Partial<Record<Lang, string>> = {};
    for (const l of ["tr", "en", "de"] as const) {
      const t = titleFromUrl(r[l]?.value);
      if (t) titles[l] = t;
    }
    return { population: r.pop ? Math.round(Number(r.pop.value)) : null, titles };
  });
}

/** UNESCO Dünya Mirası alanları, milli parklar ve turistik yerler — en çok bilinenden başlayarak */
export function getPlaces(meta: CountryMeta, lang: Lang): Promise<Place[]> {
  return cached(`places:${meta.code}:${lang}`, async () => {
    const rows = await sparql(`
      SELECT ?place ?placeLabel ?placeDescription ?img ?article ?sl WHERE {
        {
          SELECT ?place (SAMPLE(?image) AS ?img) (MAX(?s) AS ?sl) WHERE {
            ${countryClause(meta)}
            { ?place wdt:P1435 wd:Q9259 } UNION { ?place wdt:P31 wd:Q46169 } UNION { ?place wdt:P31 wd:Q570116 }
            ?place wdt:P17 ?country; wdt:P18 ?image; wikibase:sitelinks ?s.
          } GROUP BY ?place ORDER BY DESC(?sl) LIMIT 10
        }
        OPTIONAL { ?article schema:about ?place; schema:isPartOf <https://${lang}.wikipedia.org/> }
        SERVICE wikibase:label { bd:serviceParam wikibase:language "${lang},en". }
      } ORDER BY DESC(?sl)`);
    const seen = new Set<string>();
    return rows
      .filter((r) => r.place && r.img && r.placeLabel)
      .map((r) => {
        const id = r.place!.value.split("/").pop()!;
        return {
          id,
          name: r.placeLabel!.value,
          description: r.placeDescription?.value ?? "",
          image: `${r.img!.value.replace(/^http:/, "https:")}?width=560`,
          url: r.article?.value ?? `https://www.wikidata.org/wiki/${id}`,
        };
      })
      .filter((p) => !/^Q\d+$/.test(p.name) && !seen.has(p.name) && seen.add(p.name))
      .slice(0, 8);
  });
}

async function summary(lang: Lang, title: string): Promise<WikiSummary | null> {
  const res = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/ /g, "_"))}`);
  if (!res.ok) return null;
  const j = await res.json();
  if (j.type === "disambiguation" || !j.extract) return null;
  return {
    title: j.title,
    extract: j.extract,
    url: j.content_urls?.desktop?.page ?? `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(title)}`,
    image: j.originalimage?.source ?? j.thumbnail?.source ?? null,
    lang,
  };
}

/** Seçili dilde Vikipedi özeti; yoksa İngilizce */
export function getSummary(meta: CountryMeta, facts: CountryFacts | null, lang: Lang): Promise<WikiSummary | null> {
  return cached(`summary:${meta.code}:${lang}`, async () => {
    const candidates: [Lang, string][] = [];
    if (facts?.titles[lang]) candidates.push([lang, facts.titles[lang]!]);
    if (lang === "tr" && meta.wiki) candidates.push(["tr", meta.wiki]);
    candidates.push([lang, meta.names[lang]]);
    if (lang !== "en" && facts?.titles.en) candidates.push(["en", facts.titles.en]);
    for (const [l, title] of candidates) {
      try {
        const s = await summary(l, title);
        if (s) return s;
      } catch {
        /* sıradakini dene */
      }
    }
    return null;
  });
}

/* ───────── İl / eyalet ───────── */


export interface RegionFacts {
  population: number | null;
  titles: Partial<Record<Lang, string>>;
}

export function getRegionFacts(r: RegionProps): Promise<RegionFacts> {
  return cached(`rfacts:${r.code}`, async () => {
    if (!r.qid || !/^Q\d+$/.test(r.qid)) return { population: null, titles: {} };
    const rows = await sparql(`
      SELECT ?tr ?en ?de (MAX(?p) AS ?pop) WHERE {
        BIND(wd:${r.qid} AS ?item)
        OPTIONAL { ?item wdt:P1082 ?p }
        OPTIONAL { ?tr schema:about ?item; schema:isPartOf <https://tr.wikipedia.org/> }
        OPTIONAL { ?en schema:about ?item; schema:isPartOf <https://en.wikipedia.org/> }
        OPTIONAL { ?de schema:about ?item; schema:isPartOf <https://de.wikipedia.org/> }
      } GROUP BY ?tr ?en ?de LIMIT 1`);
    const row = rows[0] ?? {};
    const titles: Partial<Record<Lang, string>> = {};
    for (const l of ["tr", "en", "de"] as const) {
      const t = titleFromUrl(row[l]?.value);
      if (t) titles[l] = t;
    }
    return { population: row.pop ? Math.round(Number(row.pop.value)) : null, titles };
  });
}

export function getRegionSummary(r: RegionProps, facts: RegionFacts | null, lang: Lang): Promise<WikiSummary | null> {
  return cached(`rsummary:${r.code}:${lang}`, async () => {
    const candidates: [Lang, string][] = [];
    if (facts?.titles[lang]) candidates.push([lang, facts.titles[lang]!]);
    if (!facts?.titles[lang] && !r.qid) candidates.push([lang, r[lang]]);
    if (lang !== "en" && facts?.titles.en) candidates.push(["en", facts.titles.en]);
    for (const [l, title] of candidates) {
      try {
        const s = await summary(l, title);
        if (s) return s;
      } catch {
        /* sıradakini dene */
      }
    }
    return null;
  });
}

/** Görülecek yer türleri: turistik yer, milli park, arkeolojik alan, kale, müze, saray, anıt, dağ, göl, plaj, park, cami, kilise */
const PLACE_TYPES = "wd:Q570116 wd:Q46169 wd:Q839954 wd:Q23413 wd:Q33506 wd:Q16560 wd:Q4989906 wd:Q8502 wd:Q23397 wd:Q40080 wd:Q22698 wd:Q32815 wd:Q16970 wd:Q12280 wd:Q34038";

function placesQuery(r: RegionProps, lang: Lang, inside: boolean) {
  const radius = Math.round(Math.min(300, Math.max(20, r.span * 111 * 0.6)));
  const within = inside && r.qid ? `FILTER EXISTS { ?place wdt:P131+ wd:${r.qid} }` : "";
  return `
    SELECT ?place ?placeLabel ?placeDescription ?img ?article ?sl WHERE {
      {
        SELECT ?place (SAMPLE(?image) AS ?img) (MAX(?s) AS ?sl) WHERE {
          SERVICE wikibase:around {
            ?place wdt:P625 ?loc.
            bd:serviceParam wikibase:center "Point(${r.lng} ${r.lat})"^^geo:wktLiteral.
            bd:serviceParam wikibase:radius "${radius}".
          }
          { ?place wdt:P1435 wd:Q9259 } UNION { VALUES ?t { ${PLACE_TYPES} } ?place wdt:P31 ?t }
          ?place wdt:P18 ?image; wikibase:sitelinks ?s.
          ${within}
        } GROUP BY ?place ORDER BY DESC(?sl) LIMIT 12
      }
      OPTIONAL { ?article schema:about ?place; schema:isPartOf <https://${lang}.wikipedia.org/> }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "${lang},en". }
    } ORDER BY DESC(?sl)`;
}

function toPlaces(rows: Binding[]): Place[] {
  const seen = new Set<string>();
  return rows
    .filter((x) => x.place && x.img && x.placeLabel)
    .map((x) => {
      const id = x.place!.value.split("/").pop()!;
      return {
        id,
        name: x.placeLabel!.value,
        description: x.placeDescription?.value ?? "",
        image: `${x.img!.value.replace(/^http:/, "https:")}?width=560`,
        url: x.article?.value ?? `https://www.wikidata.org/wiki/${id}`,
      };
    })
    .filter((p) => !/^Q\d+$/.test(p.name) && !seen.has(p.name) && seen.add(p.name))
    .slice(0, 8);
}

/** Şehrin içindeki yerler; az sonuç çıkarsa çevredeki yerler (nearby=true) */
export function getRegionPlaces(r: RegionProps, lang: Lang): Promise<{ places: Place[]; nearby: boolean }> {
  return cached(`rplaces:${r.code}:${lang}`, async () => {
    if (r.lat == null || r.lng == null) return { places: [], nearby: false };
    if (r.qid && /^Q\d+$/.test(r.qid)) {
      try {
        const inside = toPlaces(await sparql(placesQuery(r, lang, true)));
        if (inside.length >= 3) return { places: inside, nearby: false };
      } catch {
        /* çevre sorgusuna geç */
      }
    }
    return { places: toPlaces(await sparql(placesQuery(r, lang, false))), nearby: true };
  });
}
