import { Search, X } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { searchKey } from "../lib/format";
import { useI18n } from "../lib/i18n";
import type { CountryMeta } from "../lib/types";

interface Props {
  meta: Record<string, CountryMeta>;
  visited: Set<string>;
  onSelect: (code: string) => void;
}

export function SearchBox({ meta, visited, onSelect }: Props) {
  const { t, lang } = useI18n();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const index = useMemo(
    // tüm dillerdeki adlarla aranabilir
    () =>
      Object.values(meta).map((m) => ({
        m,
        key: [...Object.values(m.names), m.official[lang], m.code].map(searchKey).join(" "),
      })),
    [meta, lang],
  );
  const results = useMemo(() => {
    const raw = q.trim().toLocaleLowerCase("tr");
    const k = searchKey(raw);
    if (!k) return [];
    // Önce birebir (Türkçe harflerle) başlayanlar, sonra harf duyarsız başlayanlar, sonra içerenler
    const score = (m: CountryMeta) =>
      m.names[lang].toLocaleLowerCase("tr").startsWith(raw) ? 0 : searchKey(m.names[lang]).startsWith(k) ? 1 : 2;
    return index
      .filter((x) => x.key.includes(k))
      .sort((a, b) => score(a.m) - score(b.m) || a.m.names[lang].length - b.m.names[lang].length || a.m.names[lang].localeCompare(b.m.names[lang], lang))
      .slice(0, 7)
      .map((x) => x.m);
  }, [q, index, lang]);

  const pick = (code: string) => {
    onSelect(code);
    setQ("");
    setOpen(false);
    inputRef.current?.blur();
  };

  return (
    <div className="relative w-full max-w-sm">
      <div className="glass-ios flex h-12 items-center gap-2 rounded-full px-4 focus-within:shadow-[0_0_0_1.5px_rgba(255,255,255,0.35),0_10px_30px_-10px_rgba(0,0,0,0.45)]">
        <Search size={18} className="shrink-0 text-white/60" aria-hidden="true" />
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setActive(0);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)); }
            if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
            if (e.key === "Enter" && results[active]) pick(results[active].code);
            if (e.key === "Escape") { setQ(""); inputRef.current?.blur(); }
          }}
          placeholder={t("search")}
          aria-label={t("searchLabel")}
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls="search-results"
          aria-autocomplete="list"
          className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-white outline-none placeholder:text-white/45"
        />
        {q && (
          <button type="button" onClick={() => setQ("")} aria-label={t("clear")} className="flex h-9 w-9 items-center justify-center rounded-full text-white/60 hover:bg-white/10">
            <X size={16} aria-hidden="true" />
          </button>
        )}
      </div>
      {open && results.length > 0 && (
        <ul id="search-results" role="listbox" className="glass absolute inset-x-0 top-14 z-30 overflow-hidden rounded-2xl py-1.5">
          {results.map((m, i) => (
            <li key={m.code} role="option" aria-selected={i === active}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(m.code)}
                onMouseEnter={() => setActive(i)}
                className={`flex min-h-11 w-full items-center gap-3 px-4 text-left text-[15px] text-white ${i === active ? "bg-white/10" : ""}`}
              >
                <span className="text-xl leading-none" aria-hidden="true">{m.flag}</span>
                <span className="flex-1 truncate">{m.names[lang]}</span>
                {visited.has(m.code) && <span className="text-xs font-semibold text-emerald-300">✓ {t("visited")}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
