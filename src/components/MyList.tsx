import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronRight, Heart, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useI18n } from "../lib/i18n";
import { loadRegions } from "../lib/regions";
import type { CountryMeta, RegionProps, User } from "../lib/types";

interface Props {
  open: boolean;
  onClose: () => void;
  user: User | null;
  meta: Record<string, CountryMeta>;
  wishlist: string[];
  visited: string[];
  onOpenPlace: (code: string) => void;
  onRemoveWish: (code: string) => void;
  onLogin: () => void;
}

/** Listedeki şehirlerin adları için il dosyalarını (önbellekten) yükler */
function useRegionNames(codes: string[], open: boolean) {
  const [names, setNames] = useState<Record<string, RegionProps>>({});
  const countries = useMemo(() => [...new Set(codes.filter((c) => c.includes("-")).map((c) => c.slice(0, 2)))].sort().join(","), [codes]);
  useEffect(() => {
    if (!open || !countries) return;
    let alive = true;
    Promise.all(countries.split(",").map((cc) => loadRegions(cc))).then((lists) => {
      if (!alive) return;
      const map: Record<string, RegionProps> = {};
      for (const list of lists) for (const r of list) map[r.properties.code] = r.properties;
      setNames(map);
    });
    return () => {
      alive = false;
    };
  }, [countries, open]);
  return names;
}

export function MyList({ open, onClose, user, meta, wishlist, visited, onOpenPlace, onRemoveWish, onLogin }: Props) {
  const { t, lang } = useI18n();
  const [tab, setTab] = useState<"wish" | "visited">("wish");
  const regionNames = useRegionNames(wishlist, open);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const items = (tab === "wish" ? wishlist : visited)
    .map((code) => {
      const m = meta[code.slice(0, 2)];
      if (!m) return null;
      const r = code.includes("-") ? regionNames[code] : undefined;
      if (code.includes("-") && !r) return { code, flag: m.flag, title: "…", sub: m.names[lang] };
      return r ? { code, flag: m.flag, title: r[lang], sub: m.names[lang] } : { code, flag: m.flag, title: m.names[lang], sub: "" };
    })
    .filter((x): x is { code: string; flag: string; title: string; sub: string } => !!x);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[55] flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-5" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mylist-title"
            onClick={(e) => e.stopPropagation()}
            initial={{ y: 30, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 20, opacity: 0 }}
            transition={{ type: "spring", stiffness: 320, damping: 32 }}
            className="glass relative flex max-h-[80svh] w-full max-w-md flex-col rounded-t-3xl sm:rounded-3xl"
          >
            <div className="flex items-center gap-3 px-6 pt-6 pb-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-400/15 text-rose-200">
                <Heart size={19} aria-hidden="true" />
              </span>
              <h2 id="mylist-title" className="m-0 font-display text-2xl text-white">{t("myList")}</h2>
              <button type="button" onClick={onClose} aria-label={t("close")} className="ml-auto flex h-10 w-10 items-center justify-center rounded-full text-white/70 hover:bg-white/10">
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {!user ? (
              <div className="flex flex-col gap-3 px-6 pb-6">
                <p className="m-0 text-sm text-white/65">{t("listLogin")}</p>
                <button type="button" onClick={onLogin} className="h-11 rounded-xl bg-white text-sm font-semibold text-[#05080f]">{t("login")}</button>
              </div>
            ) : (
              <>
                <div role="tablist" className="mx-6 flex rounded-xl bg-white/[0.06] p-1">
                  {(
                    [
                      ["wish", t("wishTab"), wishlist.length],
                      ["visited", t("visitedTab"), visited.length],
                    ] as const
                  ).map(([k, label, n]) => (
                    <button
                      key={k}
                      type="button"
                      role="tab"
                      aria-selected={tab === k}
                      onClick={() => setTab(k)}
                      className={`h-9 flex-1 rounded-lg text-sm font-medium ${tab === k ? "bg-white text-[#05080f]" : "text-white/70 hover:text-white"}`}
                    >
                      {label} <span className="opacity-60">{n}</span>
                    </button>
                  ))}
                </div>
                <div className="mt-3 overflow-y-auto overscroll-contain px-3 pb-5">
                  {items.length === 0 ? (
                    <p className="m-0 px-3 py-6 text-center text-sm text-white/55">{tab === "wish" ? t("wishEmpty") : t("visitedEmpty")}</p>
                  ) : (
                    <ul className="m-0 flex list-none flex-col gap-1 p-0">
                      {items.map((it) => (
                        <li key={it.code} className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onOpenPlace(it.code)}
                            className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-white/[0.07]"
                          >
                            <span className="text-2xl leading-none" aria-hidden="true">{it.flag}</span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-[15px] text-white">{it.title}</span>
                              {it.sub && <span className="block truncate text-xs text-white/50">{it.sub}</span>}
                            </span>
                            {tab === "visited" ? (
                              <Check size={16} className="text-emerald-300" aria-hidden="true" />
                            ) : (
                              <ChevronRight size={16} className="text-white/35" aria-hidden="true" />
                            )}
                          </button>
                          {tab === "wish" && (
                            <button
                              type="button"
                              onClick={() => onRemoveWish(it.code)}
                              aria-label={`${t("removeWish")}: ${it.title}`}
                              title={t("removeWish")}
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white/45 hover:bg-white/10 hover:text-white"
                            >
                              <X size={16} aria-hidden="true" />
                            </button>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
