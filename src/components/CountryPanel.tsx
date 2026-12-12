import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Building2, Check, ExternalLink, Heart, MapPin, MessageSquare, PenLine, Search, X } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { api, ApiError } from "../lib/api";
import { currencyName, formatNumber, formatPopulation, languageName, regionName, regionTypeName, searchKey, timeAgo } from "../lib/format";
import { hasKey, useI18n } from "../lib/i18n";
import type { Comment, CountryData, CountryMeta, Note, RegionFeature, RegionProps, User } from "../lib/types";
import { getFacts, getPlaces, getRegionFacts, getRegionPlaces, getRegionSummary, getSummary, type CountryFacts, type Place, type RegionFacts, type WikiSummary } from "../lib/wiki";
import { Comments } from "./Comments";
import { LocalTime } from "./LocalTime";
import { useToast } from "./Toast";

interface Props {
  meta: CountryMeta;
  visited: boolean;
  user: User | null;
  isDesktop: boolean;
  onClose: () => void;
  onLogin: () => void;
  onRegister: () => void;
  onVisitedChange: (code: string, visited: boolean) => void;
  regions: RegionFeature[];
  regionsLoading: boolean;
  region: RegionProps | null;
  onSelectRegion: (code: string | null) => void;
  wishlist: Set<string>;
  onWishChange: (code: string, wish: boolean) => void;
}

function Skeleton({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-xl bg-white/[0.06] ${className}`} />;
}

function useErrorText() {
  const { t } = useI18n();
  return (err: unknown) => (err instanceof ApiError ? (hasKey(err.code) ? t(err.code) : err.message) : t("genericError"));
}

/** Yorumlar + yönetici notu (ülke "TR" veya il "TR-35") */
function usePlaceData(code: string, userId: number | undefined) {
  const [data, setData] = useState<CountryData | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    let alive = true;
    setData(null);
    setError(false);
    api
      .country(code)
      .then((d) => alive && setData(d))
      .catch(() => alive && setError(true));
    return () => {
      alive = false;
    };
  }, [code, userId]);
  return { data, setData, error };
}

/* ───────── Ortak parçalar ───────── */

/** "♡ Gitmek istiyorum" — ülke veya şehir için */
function WishButton({ code, name, wished, user, onLogin, onChange }: { code: string; name: string; wished: boolean; user: User | null; onLogin: () => void; onChange: (code: string, wish: boolean) => void }) {
  const { t } = useI18n();
  const notify = useToast();
  const errText = useErrorText();
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    if (!user) return onLogin();
    setBusy(true);
    onChange(code, !wished); // anında göster, hata olursa geri al
    try {
      await api.setWish(code, !wished);
      notify(!wished ? t("wishAdded", { c: name }) : t("wishRemoved"));
    } catch (err) {
      onChange(code, wished);
      notify(errText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={busy}
      aria-pressed={wished}
      title={wished ? t("removeWish") : undefined}
      className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-sm font-medium disabled:opacity-60 ${
        wished ? "bg-rose-400/15 text-rose-200 hover:bg-rose-400/25" : "border border-white/20 text-white hover:bg-white/10"
      }`}
    >
      {wished ? (
        <>
          <Heart size={15} aria-hidden="true" className="fill-rose-300 text-rose-300" /> {t("inWishlist")}
        </>
      ) : (
        t("wantToGo")
      )}
    </button>
  );
}

function NoteBox({ code, note, admin, onSaved }: { code: string; note: Note | null; admin: boolean; onSaved: (n: Note | null) => void }) {
  const { t, lang } = useI18n();
  const notify = useToast();
  const errText = useErrorText();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(note?.body ?? "");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setDraft(note?.body ?? "");
    setEditing(false);
  }, [code, note]);

  const save = async () => {
    setBusy(true);
    try {
      const res = await api.saveNote(code, draft);
      onSaved(res.note);
      setEditing(false);
      notify(res.note ? t("noteSaved") : t("noteDeleted"));
    } catch (err) {
      notify(errText(err));
    } finally {
      setBusy(false);
    }
  };

  if (admin && editing)
    return (
      <div className="flex flex-col gap-2 rounded-2xl border border-amber-300/30 bg-amber-300/[0.06] p-4">
        <label htmlFor={`note-${code}`} className="text-xs font-semibold tracking-wider text-amber-200 uppercase">{t("adminNote")}</label>
        <textarea
          id={`note-${code}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={5}
          maxLength={4000}
          placeholder={t("notePlaceholder")}
          className="w-full resize-y rounded-xl border border-white/12 bg-black/25 px-3.5 py-2.5 text-[16px] text-white outline-none focus:border-amber-200/60"
        />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => { setEditing(false); setDraft(note?.body ?? ""); }} className="h-10 rounded-xl px-4 text-sm text-white/70 hover:bg-white/10">{t("cancel")}</button>
          <button type="button" onClick={save} disabled={busy} className="h-10 rounded-xl bg-amber-200 px-4 text-sm font-semibold text-[#1a1203] disabled:opacity-50">{t("save")}</button>
        </div>
      </div>
    );
  if (note)
    return (
      <div className="rounded-2xl border border-amber-300/30 bg-amber-300/[0.06] p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold tracking-wider text-amber-200 uppercase">{t("adminNote")}</span>
          {admin && (
            <button type="button" onClick={() => setEditing(true)} aria-label={t("editNote")} className="flex h-9 w-9 items-center justify-center rounded-full text-amber-100 hover:bg-white/10">
              <PenLine size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        <p className="m-0 mt-2 text-[15px] leading-relaxed whitespace-pre-line text-white/90">{note.body}</p>
        <p className="m-0 mt-2 text-xs text-white/40">{t("updated", { t: timeAgo(note.updatedAt, lang, t("justNow")) })}</p>
      </div>
    );
  if (admin)
    return (
      <button type="button" onClick={() => setEditing(true)} className="flex h-11 items-center justify-center gap-2 rounded-2xl border border-dashed border-amber-200/40 text-sm text-amber-100 hover:bg-amber-300/[0.06]">
        <PenLine size={16} aria-hidden="true" /> {t("addAdminNote")}
      </button>
    );
  return null;
}

function SummaryBlock({ summary }: { summary: WikiSummary | null | undefined }) {
  const { t, lang } = useI18n();
  if (summary === undefined)
    return (
      <div className="flex flex-col gap-2">
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-4/5" />
      </div>
    );
  if (!summary) return <p className="m-0 text-sm text-white/50">{t("summaryError")}</p>;
  return (
    <>
      <p className="m-0 text-[15px] leading-relaxed text-white/80" lang={summary.lang}>{summary.extract}</p>
      <a href={summary.url} target="_blank" rel="noopener noreferrer" className="inline-flex w-fit items-center gap-1.5 text-sm text-sky-300 hover:text-sky-200">
        {t("readMore")} {summary.lang !== lang && t("inEnglish")} <ExternalLink size={14} aria-hidden="true" />
      </a>
    </>
  );
}

function Facts({ rows }: { rows: [string, string][] }) {
  if (!rows.length) return null;
  return (
    <dl className="m-0 grid grid-cols-2 gap-2">
      {rows.map(([k, v]) => (
        <div key={k} className="rounded-xl bg-white/[0.04] px-3 py-2.5">
          <dt className="text-xs text-white/50">{k}</dt>
          <dd className="m-0 mt-0.5 text-sm font-medium text-white">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function PlacesBlock({ id, places, title, empty }: { id: string; places: Place[] | null | undefined; title: string; empty: string }) {
  const { t } = useI18n();
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h3 id={id} className="m-0 flex items-center gap-2 font-display text-xl text-white">
        <MapPin size={18} className="text-amber-200" aria-hidden="true" /> {title}
      </h3>
      {places === undefined ? (
        <div className="flex gap-3 overflow-hidden">
          <Skeleton className="h-48 w-44 shrink-0" />
          <Skeleton className="h-48 w-44 shrink-0" />
        </div>
      ) : places && places.length > 0 ? (
        <ul className="-mx-5 m-0 flex list-none snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2" tabIndex={0} aria-label={t("placesList")}>
          {places.map((p) => (
            <li key={p.id} className="w-44 shrink-0 snap-start">
              <a href={p.url} target="_blank" rel="noopener noreferrer" className="group block overflow-hidden rounded-2xl bg-white/[0.04]">
                <img src={p.image} alt={p.name} loading="lazy" decoding="async" className="h-28 w-full object-cover transition-transform duration-500 group-hover:scale-105" />
                <div className="p-3">
                  <p className="m-0 line-clamp-2 text-sm font-semibold text-white">{p.name}</p>
                  {p.description && <p className="m-0 mt-1 line-clamp-2 text-xs text-white/55">{p.description}</p>}
                </div>
              </a>
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-sm text-white/50">{empty}</p>
      )}
    </section>
  );
}

function Hero({ image, loading, onClose, back, children }: { image?: string | null; loading: boolean; onClose: () => void; back?: { label: string; onClick: () => void }; children: ReactNode }) {
  const { t } = useI18n();
  return (
    <div className="relative">
      {image ? (
        <img src={image} alt="" className="h-44 w-full object-cover sm:h-52" decoding="async" />
      ) : loading ? (
        <Skeleton className="h-44 rounded-none sm:h-52" />
      ) : (
        <div className={back ? "h-32" : "h-24"} />
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-[#0a0f1c] via-[#0a0f1c]/30 to-transparent" />
      {back && (
        <button type="button" onClick={back.onClick} className="absolute top-3 left-3 flex h-11 max-w-[70%] items-center gap-1.5 rounded-full bg-black/45 pr-4 pl-3 text-sm font-medium text-white backdrop-blur-md hover:bg-black/65">
          <ArrowLeft size={18} aria-hidden="true" className="shrink-0" /> <span className="truncate">{back.label}</span>
        </button>
      )}
      <button type="button" onClick={onClose} aria-label={t("close")} className="absolute top-3 right-3 flex h-11 w-11 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md hover:bg-black/65">
        <X size={20} aria-hidden="true" />
      </button>
      <div className="absolute inset-x-5 bottom-3 flex items-end gap-3">{children}</div>
    </div>
  );
}

/* ───────── Şehir listesi ───────── */

const LIMIT = 12;

const RegionList = memo(function RegionList({ regions, loading, counts, notes, wishlist, onSelect }: { regions: RegionFeature[]; loading: boolean; counts: Record<string, number>; notes: Set<string>; wishlist: Set<string>; onSelect: (code: string) => void }) {
  const { t, lang } = useI18n();
  const [q, setQ] = useState("");
  const [all, setAll] = useState(false);
  const sorted = useMemo(() => {
    const collator = new Intl.Collator(lang);
    return regions.map((r) => r.properties).sort((a, b) => (counts[b.code] ?? 0) - (counts[a.code] ?? 0) || collator.compare(a[lang], b[lang]));
  }, [regions, lang, counts]);
  const key = searchKey(q);
  const list = key ? sorted.filter((r) => searchKey(r.tr).includes(key) || searchKey(r.en).includes(key) || searchKey(r.de).includes(key)) : sorted;
  const shown = all || key ? list : list.slice(0, LIMIT);

  if (!loading && regions.length === 0) return null;
  return (
    <section aria-labelledby="cities-title" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-2">
        <h3 id="cities-title" className="m-0 flex items-center gap-2 font-display text-xl text-white">
          <Building2 size={18} className="text-amber-200" aria-hidden="true" /> {t("cities")}
        </h3>
        {regions.length > 0 && <span className="text-xs text-white/40">{regions.length}</span>}
      </div>
      {loading ? (
        <div className="grid grid-cols-2 gap-2" role="status">
          {Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-10" />)}
          <span className="sr-only">{t("citiesLoading")}</span>
        </div>
      ) : (
        <>
          <p className="m-0 text-sm text-white/50">{t("citiesHint")}</p>
          {regions.length > LIMIT && (
            <label className="relative block">
              <span className="sr-only">{t("citySearch")}</span>
              <Search size={15} aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-white/40" />
              <input
                type="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder={t("citySearch")}
                className="h-10 w-full rounded-xl border border-white/12 bg-black/25 pr-3 pl-9 text-[16px] text-white outline-none placeholder:text-white/35 focus:border-white/35"
              />
            </label>
          )}
          {shown.length ? (
            <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0">
              {shown.map((r) => (
                <li key={r.code}>
                  <button
                    type="button"
                    onClick={() => onSelect(r.code)}
                    className="flex h-10 w-full items-center gap-1.5 rounded-xl bg-white/[0.05] px-3 text-left text-sm text-white/90 hover:bg-white/[0.11]"
                  >
                    <span className="min-w-0 flex-1 truncate">{r[lang]}</span>
                    {wishlist.has(r.code) && <Heart size={12} className="shrink-0 fill-rose-300 text-rose-300" aria-label={t("inWishlist")} />}
                    {notes.has(r.code) && <PenLine size={12} className="shrink-0 text-amber-200" aria-label={t("adminNote")} />}
                    {counts[r.code] ? (
                      <span className="flex shrink-0 items-center gap-0.5 text-xs text-sky-200/80" aria-label={t("tipCount", { n: counts[r.code] })}>
                        <MessageSquare size={11} aria-hidden="true" /> {counts[r.code]}
                      </span>
                    ) : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 text-sm text-white/50">{t("noCityMatch")}</p>
          )}
          {!key && list.length > LIMIT && (
            <button type="button" onClick={() => setAll((v) => !v)} className="h-10 rounded-xl border border-white/15 text-sm text-white/80 hover:bg-white/10">
              {all ? t("showLess") : t("showAll", { n: list.length })}
            </button>
          )}
        </>
      )}
    </section>
  );
});

/* ───────── Şehir (il / eyalet) görünümü ───────── */

interface RegionViewProps {
  region: RegionProps;
  meta: CountryMeta;
  user: User | null;
  onBack: () => void;
  onClose: () => void;
  onLogin: () => void;
  onRegister: () => void;
  onCountChange: (code: string, d: number) => void;
  wished: boolean;
  onWishChange: (code: string, wish: boolean) => void;
}

function RegionView({ region, meta, user, onBack, onClose, onLogin, onRegister, onCountChange, wished, onWishChange }: RegionViewProps) {
  const { t, lang } = useI18n();
  const [facts, setFacts] = useState<RegionFacts | null>(null);
  const [summary, setSummary] = useState<WikiSummary | null | undefined>(undefined);
  const [places, setPlaces] = useState<{ places: Place[]; nearby: boolean } | null | undefined>(undefined);
  const { data, setData, error } = usePlaceData(region.code, user?.id);
  const name = region[lang];

  useEffect(() => {
    let alive = true;
    setSummary(undefined);
    setPlaces(undefined);
    setFacts(null);
    getRegionFacts(region)
      .catch(() => null)
      .then((f) => {
        if (!alive) return;
        setFacts(f);
        return getRegionSummary(region, f, lang);
      })
      .then((s) => alive && setSummary(s ?? null))
      .catch(() => alive && setSummary(null));
    getRegionPlaces(region, lang)
      .then((p) => alive && setPlaces(p))
      .catch(() => alive && setPlaces(null));
    return () => {
      alive = false;
    };
  }, [region, lang]);

  const setComments = (fn: (c: Comment[]) => Comment[]) => setData((d) => (d ? { ...d, comments: fn(d.comments) } : d));
  const rows: [string, string][] = [[t("countryLabel"), `${meta.flag} ${meta.names[lang]}`]];
  if (facts?.population) rows.push([t("population"), formatPopulation(facts.population, lang)]);
  const kind = region.type ? regionTypeName(region.type, lang) : "";
  if (kind) rows.push([t("regionKind"), kind]);

  return (
    <>
      <Hero image={summary?.image} loading={summary === undefined} onClose={onClose} back={{ label: t("backTo", { c: meta.names[lang] }), onClick: onBack }}>
        <div className="min-w-0">
          <p className="m-0 text-sm text-white/60">{meta.flag} {meta.names[lang]}</p>
          <h2 className="m-0 font-display text-3xl leading-tight text-white">{name}</h2>
        </div>
      </Hero>
      <div className="flex flex-col gap-5 px-5 pt-4 pb-8">
        <div className="flex flex-wrap items-center gap-2">
          <WishButton code={region.code} name={name} wished={wished} user={user} onLogin={onLogin} onChange={onWishChange} />
        </div>
        <NoteBox code={region.code} note={data?.note ?? null} admin={!!user?.admin} onSaved={(note) => setData((d) => (d ? { ...d, note } : d))} />
        <section className="flex flex-col gap-3">
          <SummaryBlock summary={summary} />
          <Facts rows={rows} />
        </section>
        <PlacesBlock
          id="region-places"
          places={places === undefined ? undefined : (places?.places ?? null)}
          title={places?.nearby ? t("nearbyPlaces") : t("places")}
          empty={t("noCityPlaces")}
        />
        {data || error ? (
          <Comments
            code={region.code}
            countryName={name}
            comments={data?.comments ?? []}
            user={user}
            available={!!data}
            onLogin={onLogin}
            onRegister={onRegister}
            onAdded={(c) => {
              setComments((list) => [c, ...list]);
              onCountChange(region.code, 1);
            }}
            onDeleted={(id) => {
              setComments((list) => list.filter((c) => c.id !== id));
              onCountChange(region.code, -1);
            }}
          />
        ) : (
          <Skeleton className="h-40 w-full" />
        )}
        <p className="m-0 text-[11px] leading-relaxed text-white/35">{t("sources")}</p>
      </div>
    </>
  );
}

/* ───────── Panel ───────── */

export function CountryPanel({ meta, visited, user, isDesktop, onClose, onLogin, onRegister, onVisitedChange, regions, regionsLoading, region, onSelectRegion, wishlist, onWishChange }: Props) {
  const { t, lang } = useI18n();
  const notify = useToast();
  const errText = useErrorText();
  const [facts, setFacts] = useState<CountryFacts | null>(null);
  const [summary, setSummary] = useState<WikiSummary | null | undefined>(undefined);
  const [places, setPlaces] = useState<Place[] | null | undefined>(undefined);
  const { data, setData, error } = usePlaceData(meta.code, user?.id);
  const [busy, setBusy] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const countryScroll = useRef(0);
  const name = meta.names[lang];
  const official = meta.official[lang];

  // Vikipedi / Wikidata (dil değişince yeniden)
  useEffect(() => {
    let alive = true;
    setSummary(undefined);
    setPlaces(undefined);
    getFacts(meta)
      .catch(() => null)
      .then((f) => {
        if (!alive) return;
        setFacts(f);
        return getSummary(meta, f, lang);
      })
      .then((s) => alive && setSummary(s ?? null))
      .catch(() => alive && setSummary(null));
    getPlaces(meta, lang)
      .then((p) => alive && setPlaces(p))
      .catch(() => alive && setPlaces(null));
    return () => {
      alive = false;
    };
  }, [meta, lang]);

  // Şehre girince en üste, ülkeye dönünce kaldığın yere
  const regionCode = region?.code ?? null;
  const prevRegion = useRef<string | null>(null);
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (regionCode && !prevRegion.current) countryScroll.current = el.scrollTop;
    el.scrollTop = regionCode ? 0 : countryScroll.current;
    prevRegion.current = regionCode;
  }, [regionCode]);

  const counts = useMemo(() => (data?.regionCounts ?? {}) as Record<string, number>, [data?.regionCounts]);
  const notes = useMemo(() => new Set(data?.regionNotes ?? []), [data?.regionNotes]);
  const onCountChange = (code: string, d: number) =>
    setData((x) => (x ? { ...x, regionCounts: { ...(x.regionCounts ?? {}), [code]: Math.max(0, ((x.regionCounts ?? {})[code] ?? 0) + d) } } : x));

  const toggleVisited = async () => {
    if (!user) return onLogin();
    setBusy(true);
    try {
      await api.setVisited(meta.code, !visited);
      onVisitedChange(meta.code, !visited);
      notify(!visited ? t("markedVisited", { c: name }) : t("unmarked"));
    } catch (err) {
      notify(errText(err));
    } finally {
      setBusy(false);
    }
  };

  const setComments = (fn: (c: Comment[]) => Comment[]) => setData((d) => (d ? { ...d, comments: fn(d.comments) } : d));

  const factRows: [string, string][] = [];
  if (meta.capital.length) factRows.push([t("capital"), meta.capital.join(", ")]);
  if (facts?.population) factRows.push([t("population"), formatPopulation(facts.population, lang)]);
  if (meta.area) factRows.push([t("area"), `${formatNumber(Math.round(meta.area), lang)} km²`]);
  if (meta.region) factRows.push([t("continent"), regionName(meta.region, lang)]);
  if (meta.languages.length) factRows.push([t("languages"), meta.languages.slice(0, 3).map((l) => languageName(l, lang)).join(", ")]);
  if (meta.currencies.length) factRows.push([t("currency"), meta.currencies.map((c) => currencyName(c.code, c.symbol, lang)).join(", ")]);

  const motionProps = isDesktop
    ? { initial: { x: 40, opacity: 0 }, animate: { x: 0, opacity: 1 }, exit: { x: 40, opacity: 0 } }
    : { initial: { y: "100%" }, animate: { y: 0 }, exit: { y: "100%" } };

  return (
    <motion.aside
      {...motionProps}
      transition={{ type: "spring", stiffness: 300, damping: 34 }}
      aria-label={t("about", { c: region ? region[lang] : name })}
      className={
        isDesktop
          ? "glass fixed top-4 right-4 bottom-4 z-40 flex w-[440px] flex-col overflow-hidden rounded-3xl"
          : "glass fixed inset-x-0 bottom-0 z-40 flex max-h-[68svh] flex-col overflow-hidden rounded-t-3xl"
      }
    >
      {!isDesktop && <div aria-hidden="true" className="mx-auto mt-2.5 h-1 w-10 shrink-0 rounded-full bg-white/25" />}

      <div ref={scroller} className="overflow-x-hidden overflow-y-auto overscroll-contain">
        <AnimatePresence mode="wait" initial={false}>
          {region ? (
            <motion.div key={region.code} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 24 }} transition={{ duration: 0.16 }}>
              <RegionView
                region={region}
                meta={meta}
                user={user}
                onBack={() => onSelectRegion(null)}
                onClose={onClose}
                onLogin={onLogin}
                onRegister={onRegister}
                onCountChange={onCountChange}
                wished={wishlist.has(region.code)}
                onWishChange={onWishChange}
              />
            </motion.div>
          ) : (
            <motion.div key="country" initial={{ opacity: 0, x: -24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.16 }}>
              <Hero image={summary?.image} loading={summary === undefined} onClose={onClose}>
                <span className="text-5xl leading-none drop-shadow-lg" aria-hidden="true">{meta.flag}</span>
                <div className="min-w-0">
                  <h2 className="m-0 font-display text-3xl leading-tight text-white">{name}</h2>
                  {official && official !== name && <p className="m-0 truncate text-sm text-white/60">{official}</p>}
                </div>
              </Hero>

              <div className="flex flex-col gap-5 px-5 pt-4 pb-8">
                <div className="flex flex-wrap items-center gap-2">
                  {visited && (
                    <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-emerald-400/15 px-3 text-sm font-semibold text-emerald-300">
                      <Check size={15} aria-hidden="true" /> {t("visited")}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={toggleVisited}
                    disabled={busy}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/20 px-3.5 text-sm font-medium text-white hover:bg-white/10 disabled:opacity-50"
                  >
                    {visited ? t("unmarkVisited") : t("markVisited")}
                  </button>
                  <WishButton code={meta.code} name={name} wished={wishlist.has(meta.code)} user={user} onLogin={onLogin} onChange={onWishChange} />
                </div>

                <LocalTime meta={meta} />

                <NoteBox code={meta.code} note={data?.note ?? null} admin={!!user?.admin} onSaved={(note) => setData((d) => (d ? { ...d, note } : d))} />

                <section className="flex flex-col gap-3">
                  <SummaryBlock summary={summary} />
                  <Facts rows={factRows} />
                </section>

                <RegionList regions={regions} loading={regionsLoading} counts={counts} notes={notes} wishlist={wishlist} onSelect={onSelectRegion} />

                <PlacesBlock id="places-title" places={places} title={t("places")} empty={t("noPlaces")} />

                {data || error ? (
                  <Comments
                    code={meta.code}
                    countryName={name}
                    comments={data?.comments ?? []}
                    user={user}
                    available={!!data}
                    onLogin={onLogin}
                    onRegister={onRegister}
                    onAdded={(c) => setComments((list) => [c, ...list])}
                    onDeleted={(id) => setComments((list) => list.filter((c) => c.id !== id))}
                  />
                ) : (
                  <Skeleton className="h-40 w-full" />
                )}

                <p className="m-0 text-[11px] leading-relaxed text-white/35">{t("sources")}</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </motion.aside>
  );
}
