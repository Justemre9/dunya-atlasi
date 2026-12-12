import { motion } from "motion/react";
import { Star, Trash2 } from "lucide-react";
import { useState } from "react";
import { api, ApiError } from "../lib/api";
import { timeAgo } from "../lib/format";
import { hasKey, useI18n } from "../lib/i18n";
import type { Comment, User } from "../lib/types";
import { useToast } from "./Toast";

interface Props {
  code: string;
  countryName: string;
  comments: Comment[];
  user: User | null;
  available: boolean;
  onLogin: () => void;
  onRegister: () => void;
  onAdded: (c: Comment) => void;
  onDeleted: (id: number) => void;
}

function Stars({ value }: { value: number }) {
  const { t } = useI18n();
  return (
    <span className="flex gap-0.5" role="img" aria-label={t("starsOf5", { n: value })}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} size={13} aria-hidden="true" className={i <= value ? "fill-amber-300 text-amber-300" : "text-white/25"} />
      ))}
    </span>
  );
}

export function Comments({ code, countryName, comments, user, available, onLogin, onRegister, onAdded, onDeleted }: Props) {
  const { t, lang } = useI18n();
  const notify = useToast();
  const [body, setBody] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const msg = (err: unknown) => (err instanceof ApiError ? (hasKey(err.code) ? t(err.code) : err.message) : t("genericError"));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSending(true);
    try {
      const res = await api.comment({ code, body, rating });
      onAdded(res.comment);
      setBody("");
      setRating(null);
      notify(t("tipPublished"));
    } catch (err) {
      setError(msg(err));
    } finally {
      setSending(false);
    }
  };

  const remove = async (id: number) => {
    if (!window.confirm(t("confirmDelete"))) return;
    try {
      await api.deleteComment(id);
      onDeleted(id);
      notify(t("commentDeleted"));
    } catch (err) {
      notify(msg(err));
    }
  };

  return (
    <section aria-labelledby="comments-title" className="flex flex-col gap-4">
      <h3 id="comments-title" className="m-0 font-display text-xl text-white">
        {t("tips")} <span className="text-base text-white/45">({comments.length})</span>
      </h3>

      {!available ? (
        <p className="m-0 rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/60">{t("tipsUnavailable")}</p>
      ) : user ? (
        <form onSubmit={submit} className="flex flex-col gap-2.5 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <p className="m-0 text-sm text-white/65">{t("tipPrompt", { c: countryName })}</p>
          <div className="flex items-center gap-2">
            <span className="text-sm text-white/60" id="rate-label">{t("rating")}</span>
            <div role="radiogroup" aria-labelledby="rate-label" className="flex">
              {[1, 2, 3, 4, 5].map((i) => (
                <button key={i} type="button" role="radio" aria-checked={rating === i} aria-label={t("stars", { n: i })} onClick={() => setRating(rating === i ? null : i)} className="flex h-10 w-9 items-center justify-center">
                  <Star size={20} aria-hidden="true" className={rating && i <= rating ? "fill-amber-300 text-amber-300" : "text-white/30"} />
                </button>
              ))}
            </div>
          </div>
          <label className="sr-only" htmlFor="c-body">{t("tipLabel")}</label>
          <textarea
            id="c-body"
            value={body}
            onChange={(e) => setBody(e.target.value)}
            maxLength={800}
            required
            minLength={5}
            rows={3}
            placeholder={t("tipPlaceholder")}
            className="w-full resize-y rounded-xl border border-white/12 bg-white/[0.04] px-3.5 py-2.5 text-[16px] text-white outline-none placeholder:text-white/35 focus:border-white/40"
          />
          {error && <p className="m-0 text-sm text-rose-300" role="alert">{error}</p>}
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-white/40">@{user.username} · {body.length}/800</span>
            <motion.button whileTap={{ scale: 0.96 }} type="submit" disabled={sending} className="h-11 rounded-xl bg-white px-5 text-sm font-semibold text-[#05080f] disabled:opacity-50">
              {sending ? t("sending") : t("publish")}
            </motion.button>
          </div>
        </form>
      ) : (
        <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <p className="m-0 text-sm text-white/65">{t("tipPrompt", { c: countryName })} {t("loginToTip")}</p>
          <div className="flex gap-2">
            <button type="button" onClick={onLogin} className="h-11 flex-1 rounded-xl bg-white text-sm font-semibold text-[#05080f]">{t("login")}</button>
            <button type="button" onClick={onRegister} className="h-11 flex-1 rounded-xl border border-white/20 text-sm font-semibold text-white hover:bg-white/10">{t("register")}</button>
          </div>
        </div>
      )}

      {comments.length === 0 && available && <p className="m-0 text-sm text-white/50">{t("noTips")}</p>}

      <ul className="m-0 flex list-none flex-col gap-3 p-0">
        {comments.map((c) => (
          <motion.li layout key={c.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-white/8 bg-white/[0.035] p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="truncate text-[15px] font-semibold text-white">{c.name}</span>
                <div className="flex items-center gap-2 text-xs text-white/45">
                  {c.rating && <Stars value={c.rating} />}
                  <time dateTime={c.createdAt}>{timeAgo(c.createdAt, lang, t("justNow"))}</time>
                </div>
              </div>
              {user && (user.admin || user.id === c.userId) && (
                <button type="button" onClick={() => remove(c.id)} aria-label={t("deleteComment", { n: c.name })} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-rose-300 hover:bg-rose-500/15">
                  <Trash2 size={17} aria-hidden="true" />
                </button>
              )}
            </div>
            <p className="m-0 mt-2.5 text-[15px] leading-relaxed whitespace-pre-line text-white/85">{c.body}</p>
          </motion.li>
        ))}
      </ul>
    </section>
  );
}
