// Ülke verisini (Türkçe adlar, temel bilgiler) ve harita sınırlarını public/data altına hazırlar.
// Kaynaklar: world-countries (ODbL), i18n-iso-countries (MIT), Natural Earth / world-atlas (kamu malı).
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const countries = require("world-countries");
const iso = require("i18n-iso-countries");
iso.registerLocale(require("i18n-iso-countries/langs/tr.json"));
const topo = require("world-atlas/countries-50m.json");

const byNumeric = new Map(countries.filter((c) => c.ccn3).map((c) => [c.ccn3, c]));
const byCode = new Map(countries.map((c) => [c.cca2, c]));

/** Natural Earth'te ISO numarası olmayan bölgeler */
const EXTRA = {
  Kosovo: { code: "XK", qid: "Q1246" },
  Somaliland: { code: "XS", qid: "Q34754", name: "Somaliland", official: "Somaliland", wiki: "Somaliland", enName: "Somaliland", enOfficial: "Republic of Somaliland", deName: "Somaliland", deOfficial: "Republik Somaliland" },
  "N. Cyprus": { code: "XC", name: "Kuzey Kıbrıs", official: "Kuzey Kıbrıs Türk Cumhuriyeti", wiki: "Kuzey Kıbrıs Türk Cumhuriyeti", qid: "Q23681", enName: "Northern Cyprus", enOfficial: "Turkish Republic of Northern Cyprus", deName: "Nordzypern", deOfficial: "Türkische Republik Nordzypern" },
};

const meta = {};
for (const g of topo.objects.countries.geometries) {
  const extra = EXTRA[g.properties.name];
  const c = g.id ? byNumeric.get(g.id) : extra ? byCode.get(extra.code) : undefined;
  const code = c?.cca2 ?? extra?.code;
  if (!code) {
    g.properties.code = null; // seçilemeyen küçük bölgeler
    continue;
  }
  g.properties.code = code;
  if (meta[code]) continue;
  const tr = c?.translations?.tur;
  const de = c?.translations?.deu;
  const enName = c?.name.common ?? g.properties.name;
  meta[code] = {
    code,
    names: {
      tr: extra?.name ?? tr?.common ?? iso.getName(code, "tr") ?? enName,
      en: extra?.enName ?? enName,
      de: extra?.deName ?? de?.common ?? enName,
    },
    official: {
      tr: extra?.official ?? tr?.official ?? c?.name.official ?? "",
      en: extra?.enOfficial ?? c?.name.official ?? "",
      de: extra?.deOfficial ?? de?.official ?? c?.name.official ?? "",
    },
    wiki: extra?.wiki ?? null,
    qid: extra?.qid ?? null,
    flag: c?.flag ?? "",
    capital: c?.capital ?? [],
    region: c?.region ?? "",
    subregion: c?.subregion ?? "",
    languages: c ? Object.keys(c.languages ?? {}) : [],
    currencies: c ? Object.entries(c.currencies ?? {}).map(([k, v]) => ({ code: k, symbol: v.symbol ?? "" })) : [],
    area: c?.area ?? null,
    latlng: c?.latlng ?? null,
    landlocked: c?.landlocked ?? false,
  };
}

mkdirSync("public/data", { recursive: true });
writeFileSync("public/data/countries.json", JSON.stringify(meta));
writeFileSync("public/data/world.json", JSON.stringify(topo));
mkdirSync("public/textures", { recursive: true });
console.log(`ülke verisi hazır: ${Object.keys(meta).length} ülke`);
