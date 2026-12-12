import { AnimatePresence, motion } from "motion/react";
import { KeyRound, Mail, UserRound, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { api, ApiError } from "../lib/api";
import { hasKey, useI18n } from "../lib/i18n";
import type { User } from "../lib/types";

export type AuthMode = "login" | "register" | "forgot" | "reset" | "email";

interface Props {
  mode: AuthMode | null;
  resetToken: string | null;
  onModeChange: (m: AuthMode | null) => void;
  onAuthed: (user: User, message?: string) => void;
}

export function AuthModal({ mode, resetToken, onModeChange, onAuthed }: Props) {
  const { t, lang } = useI18n();
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [password2, setPassword2] = useState("");
  const [website, setWebsite] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const firstRef = useRef<HTMLInputElement>(null);
  const open = mode !== null;
  const close = () => onModeChange(null);

  useEffect(() => {
    if (!open) return;
    setPassword("");
    setPassword2("");
    setError(null);
    setInfo(null);
    const tm = setTimeout(() => firstRef.current?.focus(), 60);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onModeChange(null);
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(tm);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, mode, onModeChange]);

  const msg = (err: unknown) => (err instanceof ApiError ? (hasKey(err.code) ? t(err.code) : err.message) : t("genericError"));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if ((mode === "register" || mode === "reset") && password !== password2) {
      setError(t("passwordMismatch"));
      return;
    }
    setBusy(true);
    try {
      if (mode === "login") {
        const r = await api.login(username, password);
        if (r.user) { onAuthed(r.user); close(); }
      } else if (mode === "register") {
        const r = await api.register(username, email, password, website);
        if (r.user) { onAuthed(r.user); close(); }
      } else if (mode === "forgot") {
        await api.forgot(email, lang);
        setInfo(t("linkSent"));
      } else if (mode === "reset" && resetToken) {
        const r = await api.reset(resetToken, password);
        if (r.user) { onAuthed(r.user, t("passwordChanged")); close(); }
      } else if (mode === "email") {
        const r = await api.setEmail(email, password);
        onAuthed(r.user, t("emailSaved"));
        close();
      }
    } catch (err) {
      setError(msg(err));
    } finally {
      setBusy(false);
    }
  };

  const input = "h-12 w-full rounded-xl border border-white/15 bg-black/30 px-4 text-[16px] text-white outline-none placeholder:text-white/35 focus:border-white/45";
  const titles: Record<AuthMode, string> = {
    login: t("login"),
    register: t("register"),
    forgot: t("forgotTitle"),
    reset: t("setNewPassword"),
    email: t("addEmailTitle"),
  };
  const submitLabel: Record<AuthMode, string> = {
    login: t("login"),
    register: t("register"),
    forgot: t("sendLink"),
    reset: t("save"),
    email: t("save"),
  };
  const Icon = mode === "forgot" || mode === "email" ? Mail : mode === "reset" ? KeyRound : UserRound;

  return (
    <AnimatePresence>
      {open && mode && (
        <motion.div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-5 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={close}>
          <motion.form
            onSubmit={submit}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="auth-title"
            initial={{ scale: 0.94, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.96, y: 8 }}
            className="glass relative flex w-full max-w-sm flex-col gap-3 rounded-3xl p-6"
          >
            <button type="button" onClick={close} aria-label={t("close")} className="absolute top-3 right-3 flex h-10 w-10 items-center justify-center rounded-full text-white/70 hover:bg-white/10">
              <X size={18} aria-hidden="true" />
            </button>
            <div className="mb-1 flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/10 text-white">
                <Icon size={19} aria-hidden="true" />
              </span>
              <h2 id="auth-title" className="m-0 font-display text-2xl text-white">{titles[mode]}</h2>
            </div>

            {mode === "forgot" && <p className="m-0 text-sm text-white/60">{t("forgotText")}</p>}
            {mode === "email" && <p className="m-0 text-sm text-white/60">{t("addEmailText")}</p>}

            {(mode === "login" || mode === "register") && (
              <>
                <label htmlFor="auth-user" className="sr-only">{mode === "login" ? t("userOrEmail") : t("username")}</label>
                <input ref={firstRef} id="auth-user" value={username} onChange={(e) => setUsername(e.target.value)} placeholder={mode === "login" ? t("userOrEmail") : t("username")} autoComplete="username" required minLength={3} maxLength={190} className={input} />
                {mode === "register" && <p className="-mt-1 m-0 text-xs text-white/45">{t("usernameHint")}</p>}
              </>
            )}

            {(mode === "register" || mode === "forgot" || mode === "email") && (
              <>
                <label htmlFor="auth-email" className="sr-only">{t("email")}</label>
                <input
                  ref={mode === "register" ? undefined : firstRef}
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t("email")}
                  autoComplete="email"
                  required
                  maxLength={190}
                  className={input}
                />
                {mode === "register" && <p className="-mt-1 m-0 text-xs text-white/45">{t("emailHint")}</p>}
              </>
            )}

            {mode !== "forgot" && (
              <>
                <label htmlFor="auth-pw" className="sr-only">{mode === "reset" ? t("newPassword") : mode === "email" ? t("currentPassword") : t("password")}</label>
                <input
                  ref={mode === "reset" ? firstRef : undefined}
                  id="auth-pw"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === "reset" ? t("newPassword") : mode === "email" ? t("currentPassword") : t("password")}
                  autoComplete={mode === "login" || mode === "email" ? "current-password" : "new-password"}
                  required
                  minLength={mode === "register" || mode === "reset" ? 8 : 1}
                  className={input}
                />
              </>
            )}

            {(mode === "register" || mode === "reset") && (
              <>
                <label htmlFor="auth-pw2" className="sr-only">{t("password2")}</label>
                <input id="auth-pw2" type="password" value={password2} onChange={(e) => setPassword2(e.target.value)} placeholder={t("password2")} autoComplete="new-password" required minLength={8} className={input} />
                <p className="-mt-1 m-0 text-xs text-white/45">{t("passwordHint")}</p>
              </>
            )}

            {mode === "register" && (
              <input type="text" value={website} onChange={(e) => setWebsite(e.target.value)} tabIndex={-1} autoComplete="off" aria-hidden="true" className="absolute -left-[9999px] h-px w-px opacity-0" />
            )}

            {error && <p className="m-0 text-sm text-rose-300" role="alert">{error}</p>}
            {info && <p className="m-0 rounded-xl bg-emerald-400/10 p-3 text-sm text-emerald-200" role="status">{info}</p>}

            {!info && (
              <button type="submit" disabled={busy} className="mt-1 h-12 rounded-xl bg-white font-semibold text-[#05080f] disabled:opacity-50">
                {busy ? t("working") : submitLabel[mode]}
              </button>
            )}

            {mode === "login" && (
              <button type="button" onClick={() => onModeChange("forgot")} className="min-h-10 text-sm text-white/60 hover:text-white">
                {t("forgot")}
              </button>
            )}
            {(mode === "login" || mode === "register") && (
              <p className="m-0 text-center text-sm text-white/55">
                {mode === "login" ? t("noAccount") : t("haveAccount")}{" "}
                <button type="button" onClick={() => onModeChange(mode === "login" ? "register" : "login")} className="min-h-10 font-semibold text-sky-300 hover:text-sky-200">
                  {mode === "login" ? t("register") : t("login")}
                </button>
              </p>
            )}
            {(mode === "forgot" || mode === "reset") && (
              <button type="button" onClick={() => onModeChange("login")} className="min-h-10 text-sm font-semibold text-sky-300 hover:text-sky-200">
                {t("backToLogin")}
              </button>
            )}
          </motion.form>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
