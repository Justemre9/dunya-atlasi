import { Moon, Sun } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import ct from "countries-and-timezones";
import { locale } from "../lib/format";
import { useI18n } from "../lib/i18n";
import { sunElevation } from "../lib/sun";
import type { CountryMeta } from "../lib/types";

/** Birden fazla saat dilimi olan ülkelerde başkentin dilimi */
const PRIMARY: Record<string, string> = {
  US: "America/New_York", CA: "America/Toronto", AU: "Australia/Sydney", BR: "America/Sao_Paulo",
  RU: "Europe/Moscow", MX: "America/Mexico_City", ID: "Asia/Jakarta", KZ: "Asia/Almaty",
  AR: "America/Argentina/Buenos_Aires", CL: "America/Santiago", CD: "Africa/Kinshasa", MN: "Asia/Ulaanbaatar",
  PT: "Europe/Lisbon", ES: "Europe/Madrid", NZ: "Pacific/Auckland", EC: "America/Guayaquil", DE: "Europe/Berlin",
  UA: "Europe/Kyiv", CN: "Asia/Shanghai", FR: "Europe/Paris", GB: "Europe/London", DK: "Europe/Copenhagen",
  NL: "Europe/Amsterdam", GL: "America/Nuuk", PG: "Pacific/Port_Moresby", FM: "Pacific/Pohnpei", KI: "Pacific/Tarawa",
  XK: "Europe/Belgrade", XC: "Asia/Nicosia", XS: "Africa/Mogadishu", MY: "Asia/Kuala_Lumpur", UZ: "Asia/Tashkent",
  CY: "Asia/Nicosia", PS: "Asia/Gaza", EG: "Africa/Cairo",
};

function zonesFor(meta: CountryMeta): string[] {
  const all = ct.getCountry(meta.code)?.timezones ?? [];
  const primary = PRIMARY[meta.code];
  const cap = meta.capital[0]?.replace(/ /g, "_").toLowerCase();
  const byCapital = cap ? all.find((z) => z.toLowerCase().endsWith(`/${cap}`)) : undefined;
  const first = primary ?? byCapital ?? all[0];
  return first ? [first, ...all.filter((z) => z !== first)] : [];
}

function isValidZone(z: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: z });
    return true;
  } catch {
    return false;
  }
}

export function LocalTime({ meta }: { meta: CountryMeta }) {
  const { t, lang } = useI18n();
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const zones = useMemo(() => zonesFor(meta).filter(isValidZone), [meta]);
  const offsets = useMemo(() => {
    const s = new Set<string>();
    for (const z of zones) {
      s.add(new Intl.DateTimeFormat("en", { timeZone: z, timeZoneName: "shortOffset" }).formatToParts(now).find((p) => p.type === "timeZoneName")?.value ?? z);
    }
    return s.size;
    // offset sayısı dakikada bir değişmez; ülke değişince yeniden hesaplanır
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zones]);

  if (!zones.length) return null;
  const zone = zones[0];
  const loc = locale(lang);
  const time = new Intl.DateTimeFormat(loc, { timeZone: zone, hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(now);
  const date = new Intl.DateTimeFormat(loc, { timeZone: zone, weekday: "long", day: "numeric", month: "long" }).format(now);
  const offset =
    new Intl.DateTimeFormat("en", { timeZone: zone, timeZoneName: "shortOffset" }).formatToParts(now).find((p) => p.type === "timeZoneName")?.value ?? "";
  const day = meta.latlng ? sunElevation(meta.latlng[0], meta.latlng[1], now) > -0.8 : null;
  const city = zone.split("/").pop()?.replace(/_/g, " ");

  return (
    <div className="flex items-center gap-4 rounded-2xl bg-white/[0.04] px-4 py-3">
      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${day ? "bg-amber-300/15 text-amber-200" : "bg-indigo-300/15 text-indigo-200"}`}>
        {day ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}
      </div>
      <div className="min-w-0 flex-1">
        <p className="m-0 text-xs text-white/50">
          {t("localTime")}
          {offsets > 1 && ` · ${city} · ${t("timeZones", { n: offsets })}`}
        </p>
        <p className="m-0 font-display text-2xl leading-tight text-white tabular-nums" aria-live="off">
          {time} <span className="font-sans text-xs text-white/45">{offset.replace("GMT", "UTC")}</span>
        </p>
        <p className="m-0 text-xs text-white/55">
          {date}
          {day !== null && ` · ${day ? t("dayThere") : t("nightThere")}`}
        </p>
      </div>
    </div>
  );
}
