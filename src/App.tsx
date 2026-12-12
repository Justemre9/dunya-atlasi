import { AnimatePresence, MotionConfig, motion, useReducedMotion } from "motion/react";
import { Globe2, Heart, LogOut, Mail, UserRound } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { feature } from "topojson-client";
import type { GeometryCollection, Topology } from "topojson-specification";
import { api } from "./lib/api";
import { I18nProvider, LANGS, useI18n, type Lang } from "./lib/i18n";
import type { CountryFeature, CountryMeta, Overview, RegionFeature, User } from "./lib/types";
import { loadRegions } from "./lib/regions";
import { GlobeView } from "./components/GlobeView";
import { SearchBox } from "./components/SearchBox";
import { CountryPanel } from "./components/CountryPanel";
import { AuthModal, type AuthMode } from "./components/AuthModal";
import { ToastProvider, useToast } from "./components/Toast";
import { MyList } from "./components/MyList";
import { ApiError } from "./lib/api";

function useViewport() {
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => {
    let raf = 0;
    const on = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setSize({ w: window.innerWidth, h: window.innerHeight }));
    };
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return size;
}

const EMPTY: Overview = { visited: [], wishlist: [], commentCounts: {}, notes: [], user: null, csrf: null };

function LangMenu() {
  const { lang, setLang, t } = useI18n();
  return (
    <div role="group" aria-label={t("language")} className="flex h-10 items-center rounded-full">
      {LANGS.map((l) => (
        <button
          key={l.code}
          type="button"
          onClick={() => setLang(l.code as Lang)}
          aria-pressed={lang === l.code}
          aria-label={l.label}
          className={`relative h-8 min-w-9 rounded-full px-2 text-xs font-semibold transition-colors duration-300 ${lang === l.code ? "text-[#05080f]" : "text-white/70 hover:text-white"}`}
        >
          {lang === l.code && (
            <motion.span
              layoutId="lang-pill"
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-white/90 shadow-[0_2px_10px_rgba(0,0,0,0.25),inset_0_1px_0_rgba(255,255,255,0.9)]"
              transition={{ type: "spring", stiffness: 420, damping: 34, mass: 0.8 }}
            />
          )}
          <span className="relative">{l.short}</span>
        </button>
      ))}
    </div>
  );
}

function Atlas() {
  const { t, lang } = useI18n();
  const notify = useToast();
  const reduceMotion = !!useReducedMotion();
  const { w, h } = useViewport();
  const isDesktop = w >= 900;
  const lowPower = useMemo(() => w < 700 || (navigator.hardwareConcurrency ?? 8) <= 4, [w]);

  const [meta, setMeta] = useState<Record<string, CountryMeta>>({});
  const [features, setFeatures] = useState<CountryFeature[]>([]);
  const [overview, setOverview] = useState<Overview>(EMPTY);
  const [selected, setSelected] = useState<string | null>(null);
  const [regions, setRegions] = useState<RegionFeature[]>([]);
  const [regionsLoading, setRegionsLoading] = useState(false);
  const [region, setRegion] = useState<string | null>(null);
  const [auth, setAuth] = useState<AuthMode | null>(null);
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [touched, setTouched] = useState(false);
  const [listOpen, setListOpen] = useState(false);

  useEffect(() => {
    Promise.all([fetch("data/countries.json").then((r) => r.json()), fetch("data/world.json").then((r) => r.json())])
      .then(([m, topo]: [Record<string, CountryMeta>, Topology<{ countries: GeometryCollection<{ name: string; code: string | null }> }>]) => {
        setMeta(m);
        setFeatures(feature(topo, topo.objects.countries).features as CountryFeature[]);
      })
      .catch(() => setLoadError(true));
  }, []);

  const refresh = useCallback(() => {
    api.overview().then(setOverview).catch(() => setOverview(EMPTY));
  }, []);
  useEffect(refresh, [refresh]);

  // Kısayollar: #giris → giriş, #sifre=TOKEN → e-postadaki şifre sıfırlama bağlantısı
  useEffect(() => {
    const check = () => {
      const h = window.location.hash;
      const m = h.match(/^#sifre=([a-f0-9]{64})$/);
      if (m) {
        setResetToken(m[1]);
        setAuth("reset");
        history.replaceState(null, "", window.location.pathname);
      } else if (h === "#giris" || h === "#yonetici") {
        setAuth("login");
        history.replaceState(null, "", window.location.pathname);
      }
    };
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, []);

  const user = overview.user;
  const visited = useMemo(() => new Set(overview.visited), [overview.visited]);
  const wishlist = useMemo(() => new Set(overview.wishlist), [overview.wishlist]);
  /** Listede ülkenin kendisi ya da bir şehri varsa ülke küresel haritada işaretlenir */
  const wishCountries = useMemo(() => new Set(overview.wishlist.map((c) => c.slice(0, 2))), [overview.wishlist]);

  const select = useCallback((code: string | null) => {
    setSelected(code);
    setRegion(null);
    if (code) setTouched(true);
  }, []);

  // Seçilen ülkenin il/eyalet sınırları (ilk seferde indirilir, sonra önbellekte)
  useEffect(() => {
    setRegions([]);
    if (!selected) return;
    let alive = true;
    setRegionsLoading(true);
    loadRegions(selected).then((list) => {
      if (!alive) return;
      setRegions(list);
      setRegionsLoading(false);
    });
    return () => {
      alive = false;
    };
  }, [selected]);

  const regionProps = useMemo(() => regions.find((r) => r.properties.code === region)?.properties ?? null, [regions, region]);

  const onAuthed = useCallback(
    (u: User, message?: string) => {
      notify(message ?? t("welcome", { n: u.username }));
      setResetToken(null);
      refresh();
    },
    [notify, t, refresh],
  );

  const logout = async () => {
    try {
      await api.logout();
    } catch {
      /* oturum zaten kapalı olabilir */
    }
    setOverview((o) => ({ ...o, user: null, visited: [], wishlist: [] }));
    setListOpen(false);
    notify(t("loggedOut"));
  };

  const onWishChange = useCallback(
    (code: string, w: boolean) =>
      setOverview((o) => ({ ...o, wishlist: w ? [code, ...o.wishlist.filter((c) => c !== code)] : o.wishlist.filter((c) => c !== code) })),
    [],
  );

  const removeWish = useCallback(
    async (code: string) => {
      onWishChange(code, false);
      try {
        await api.setWish(code, false);
      } catch (err) {
        onWishChange(code, true);
        notify(err instanceof ApiError ? err.message : t("genericError"));
      }
    },
    [onWishChange, notify, t],
  );

  /** Listeden bir yere git: ülke "JP" veya şehir "JP-13" */
  const openPlace = useCallback((code: string) => {
    setListOpen(false);
    setSelected(code.slice(0, 2));
    setRegion(code.includes("-") ? code : null);
    setTouched(true);
  }, []);

  const onVisitedChange = useCallback(
    (code: string, v: boolean) => setOverview((o) => ({ ...o, visited: v ? [...o.visited, code] : o.visited.filter((c) => c !== code) })),
    [],
  );

  const panelOpen = !!selected && !!meta[selected];
  const globeW = isDesktop && panelOpen ? w - 460 : w;
  const globeH = !isDesktop && panelOpen ? Math.round(h * 0.36) : h;
  const ready = features.length > 0;
  const compact = panelOpen && !isDesktop;

  return (
    <div className="relative h-[100svh] w-full overflow-hidden bg-[#000005]">
      <main className="absolute top-0 left-0" style={{ width: globeW, height: globeH }}>
        {ready && (
          <GlobeView
            features={features}
            meta={meta}
            visited={visited}
            wished={wishCountries}
            selected={selected}
            onSelect={select}
            regions={regions}
            region={region}
            onSelectRegion={setRegion}
            width={globeW}
            height={globeH}
            lowPower={lowPower}
            reduceMotion={reduceMotion}
            dayNight={false}
            lang={lang}
          />
        )}
      </main>

      {!ready && !loadError && (
        <div className="absolute inset-0 flex items-center justify-center" role="status">
          <div className="h-40 w-40 animate-pulse rounded-full bg-[radial-gradient(circle_at_35%_30%,#3b6ea8,#0b1d38_70%)] opacity-70" />
          <span className="sr-only">{t("loading")}</span>
        </div>
      )}
      {loadError && <p className="absolute inset-0 m-auto h-fit text-center text-white/70">{t("loadError")}</p>}

      {/* Üst bar */}
      <div aria-hidden="true" className="soft-top pointer-events-none absolute inset-x-0 top-0 z-20" />
      <header className={`pointer-events-none absolute top-0 left-0 z-30 flex flex-col gap-3 p-4 sm:p-6 ${isDesktop && panelOpen ? "right-[460px]" : "right-0"}`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          {!compact && (
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8 }} className="pointer-events-auto">
              <h1 className="m-0 flex items-center gap-2 font-display text-3xl leading-none text-white [text-shadow:0_2px_16px_rgba(0,0,0,0.8)] sm:text-4xl">
                <Globe2 size={26} className="text-sky-200" aria-hidden="true" /> {t("title")}
              </h1>
              <p className="m-0 mt-1.5 text-sm text-white/55">{t("subtitle")}</p>
            </motion.div>
          )}
          <div className="pointer-events-auto ml-auto flex flex-wrap items-center justify-end gap-2">
            <div className="glass-ios flex h-12 items-center gap-0.5 rounded-full p-1">
            <button
              type="button"
              onClick={() => setListOpen(true)}
              aria-label={t("myList")}
              title={t("myList")}
              className="flex h-10 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-white transition-colors hover:bg-white/10"
            >
              <Heart size={16} aria-hidden="true" className={wishlist.size ? "fill-rose-300 text-rose-300" : ""} />
              <span className="hidden sm:inline">{t("myList")}</span>
              {wishlist.size > 0 && <span className="text-rose-200">{wishlist.size}</span>}
            </button>
            <span aria-hidden="true" className="h-5 w-px bg-white/15" />
            <LangMenu />
            <span aria-hidden="true" className="h-5 w-px bg-white/15" />
            {user ? (
              <div className="flex h-10 items-center gap-1 rounded-full pr-0.5 pl-2.5 text-sm text-white">
                <UserRound size={15} aria-hidden="true" className={user.admin ? "text-amber-200" : "text-white/70"} />
                <span className="max-w-[9rem] truncate">{user.username}</span>
                {!user.hasEmail && (
                  <button type="button" onClick={() => setAuth("email")} title={t("addEmail")} aria-label={t("addEmail")} className="flex h-8 items-center gap-1 rounded-full px-2 text-xs text-amber-200 hover:bg-white/10">
                    <Mail size={14} aria-hidden="true" /> <span className="hidden sm:inline">{t("addEmail")}</span>
                  </button>
                )}
                {visited.size > 0 && <span className="hidden text-emerald-300 sm:inline">· ✓ {visited.size}</span>}
                <button type="button" onClick={logout} aria-label={t("logout")} title={t("logout")} className="flex h-8 w-8 items-center justify-center rounded-full text-white/70 hover:bg-white/10">
                  <LogOut size={15} aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button type="button" onClick={() => setAuth("login")} className="h-10 rounded-full px-4 text-sm font-semibold text-white transition-colors hover:bg-white/10">
                {t("login")}
              </button>
            )}
            </div>
          </div>
        </div>
        {ready && !compact && (
          <div className="pointer-events-auto">
            <SearchBox meta={meta} visited={visited} onSelect={select} />
          </div>
        )}
        {user && visited.size > 0 && !compact && (
          <p className="m-0 text-sm text-emerald-200/80 [text-shadow:0_1px_8px_rgba(0,0,0,0.9)]">✓ {visited.size === 1 ? t("visitedCountOne") : t("visitedCount", { n: visited.size })}</p>
        )}
      </header>

      <AnimatePresence>
        {ready && !touched && !panelOpen && (
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1, transition: { delay: 1.5 } }}
            exit={{ opacity: 0 }}
            className="glass pointer-events-none absolute bottom-16 left-1/2 m-0 -translate-x-1/2 rounded-full px-4 py-2 text-sm whitespace-nowrap text-white/80"
          >
            {t("hint")}
          </motion.p>
        )}
      </AnimatePresence>

      {!compact && (
        <footer className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex items-end justify-between gap-4 p-4 text-[11px] text-white/25">
          <span>Emre Özbek</span>
          <span className={`text-right ${isDesktop && panelOpen ? "mr-[460px]" : ""}`}>Wikipedia · Wikidata · Natural Earth · NASA</span>
        </footer>
      )}

      <AnimatePresence>
        {panelOpen && (
          <CountryPanel
            key={selected}
            meta={meta[selected!]}
            visited={visited.has(selected!)}
            user={user}
            isDesktop={isDesktop}
            onClose={() => select(null)}
            onLogin={() => setAuth("login")}
            onRegister={() => setAuth("register")}
            onVisitedChange={onVisitedChange}
            regions={regions}
            regionsLoading={regionsLoading}
            region={regionProps}
            onSelectRegion={setRegion}
            wishlist={wishlist}
            onWishChange={onWishChange}
          />
        )}
      </AnimatePresence>

      <MyList
        open={listOpen}
        onClose={() => setListOpen(false)}
        user={user}
        meta={meta}
        wishlist={overview.wishlist}
        visited={overview.visited}
        onOpenPlace={openPlace}
        onRemoveWish={removeWish}
        onLogin={() => {
          setListOpen(false);
          setAuth("login");
        }}
      />
      <AuthModal mode={auth} resetToken={resetToken} onModeChange={setAuth} onAuthed={onAuthed} />
    </div>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <I18nProvider>
        <ToastProvider>
          <Atlas />
        </ToastProvider>
      </I18nProvider>
    </MotionConfig>
  );
}
