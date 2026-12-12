import type { Lang } from "./i18n";

const LOCALE: Record<Lang, string> = { tr: "tr-TR", en: "en-GB", de: "de-DE" };
export const locale = (lang: Lang) => LOCALE[lang];

const REGIONS: Record<string, Record<Lang, string>> = {
  Africa: { tr: "Afrika", en: "Africa", de: "Afrika" },
  Americas: { tr: "Amerika", en: "Americas", de: "Amerika" },
  Asia: { tr: "Asya", en: "Asia", de: "Asien" },
  Europe: { tr: "Avrupa", en: "Europe", de: "Europa" },
  Oceania: { tr: "Okyanusya", en: "Oceania", de: "Ozeanien" },
  Antarctic: { tr: "Antarktika", en: "Antarctica", de: "Antarktis" },
};

const cache = new Map<string, Intl.DisplayNames | null>();
function names(lang: Lang, type: "language" | "currency") {
  const k = `${lang}:${type}`;
  if (!cache.has(k)) {
    try {
      cache.set(k, new Intl.DisplayNames([LOCALE[lang]], { type }));
    } catch {
      cache.set(k, null);
    }
  }
  return cache.get(k)!;
}

export const formatNumber = (n: number, lang: Lang) => new Intl.NumberFormat(LOCALE[lang]).format(n);

export function formatPopulation(n: number, lang: Lang) {
  const nf = new Intl.NumberFormat(LOCALE[lang], { maximumFractionDigits: 1 });
  const words = { tr: ["milyar", "milyon"], en: ["billion", "million"], de: ["Mrd.", "Mio."] }[lang];
  if (n >= 1e9) return `${nf.format(n / 1e9)} ${words[0]}`;
  if (n >= 1e6) return `${nf.format(n / 1e6)} ${words[1]}`;
  return formatNumber(n, lang);
}

export const regionName = (r: string, lang: Lang) => REGIONS[r]?.[lang] ?? r;

export function languageName(code: string, lang: Lang) {
  try {
    const n = names(lang, "language")?.of(code);
    if (n && n.toLowerCase() !== code) return n.charAt(0).toLocaleUpperCase(LOCALE[lang]) + n.slice(1);
  } catch {
    /* bilinmeyen kod */
  }
  return code.toUpperCase();
}

export function currencyName(code: string, symbol: string, lang: Lang) {
  let name = code;
  try {
    name = names(lang, "currency")?.of(code) ?? code;
  } catch {
    /* bilinmeyen kod */
  }
  return symbol && symbol !== code ? `${name} (${symbol})` : name;
}

export function timeAgo(iso: string, lang: Lang, justNow: string) {
  const rel = new Intl.RelativeTimeFormat(LOCALE[lang], { numeric: "auto" });
  const diff = (new Date(iso).getTime() - Date.now()) / 1000;
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ["year", 31536000],
    ["month", 2592000],
    ["week", 604800],
    ["day", 86400],
    ["hour", 3600],
    ["minute", 60],
  ];
  for (const [unit, s] of steps) if (Math.abs(diff) >= s) return rel.format(Math.round(diff / s), unit);
  return justNow;
}

/** Harf duyarsız arama anahtarı (Türkçe ve Almanca harfler dahil) */
export const searchKey = (s: string) =>
  s
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ı/g, "i")
    .replace(/ß/g, "ss");

const REGION_TYPES: Record<string, Record<"tr" | "en" | "de", string>> = {
  province: { tr: "İl", en: "Province", de: "Provinz" },
  district: { tr: "Bölge / ilçe", en: "District", de: "Distrikt" },
  region: { tr: "Bölge", en: "Region", de: "Region" },
  state: { tr: "Eyalet", en: "State", de: "Bundesstaat" },
  county: { tr: "İlçe / kontluk", en: "County", de: "County" },
  department: { tr: "Departman", en: "Department", de: "Departement" },
  municipality: { tr: "Belediye", en: "Municipality", de: "Gemeinde" },
  prefecture: { tr: "Prefektörlük", en: "Prefecture", de: "Präfektur" },
  governorate: { tr: "Valilik", en: "Governorate", de: "Gouvernement" },
  "autonomous community": { tr: "Özerk topluluk", en: "Autonomous community", de: "Autonome Gemeinschaft" },
  canton: { tr: "Kanton", en: "Canton", de: "Kanton" },
  city: { tr: "Şehir", en: "City", de: "Stadt" },
  territory: { tr: "Bölge (territory)", en: "Territory", de: "Territorium" },
  republic: { tr: "Cumhuriyet", en: "Republic", de: "Republik" },
  emirate: { tr: "Emirlik", en: "Emirate", de: "Emirat" },
  parish: { tr: "Bucak", en: "Parish", de: "Gemeindebezirk" },
};

/** Natural Earth tür adını ("Province", "Voivodeship|Province") seçili dile çevir */
export function regionTypeName(type: string, lang: "tr" | "en" | "de"): string {
  for (const part of type.split("|")) {
    const hit = REGION_TYPES[part.trim().toLowerCase()];
    if (hit) return hit[lang];
  }
  return lang === "en" ? type.split("|")[0] : "";
}
