import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

export type Lang = "tr" | "en" | "de";
export const LANGS: { code: Lang; label: string; short: string }[] = [
  { code: "tr", label: "Türkçe", short: "TR" },
  { code: "en", label: "English", short: "EN" },
  { code: "de", label: "Deutsch", short: "DE" },
];

const dict = {
  wantToGo: { tr: "♡ Gitmek istiyorum", en: "♡ I want to go", de: "♡ Will ich hin" },
  inWishlist: { tr: "Listemde", en: "On my list", de: "Auf meiner Liste" },
  removeWish: { tr: "Listeden çıkar", en: "Remove from list", de: "Von der Liste entfernen" },
  wishAdded: { tr: "{c} listene eklendi", en: "{c} added to your list", de: "{c} zur Liste hinzugefügt" },
  wishRemoved: { tr: "Listenden çıkarıldı", en: "Removed from your list", de: "Von der Liste entfernt" },
  myList: { tr: "Listem", en: "My list", de: "Meine Liste" },
  wishTab: { tr: "Gitmek istediklerim", en: "Want to go", de: "Will ich hin" },
  visitedTab: { tr: "Gittiklerim", en: "Been there", de: "War ich schon" },
  wishEmpty: { tr: "Listen boş. Bir ülke ya da şehir aç, “♡ Gitmek istiyorum”a dokun.", en: "Your list is empty. Open a country or region and tap “♡ I want to go”.", de: "Deine Liste ist leer. Öffne ein Land oder eine Region und tippe auf „♡ Will ich hin“." },
  visitedEmpty: { tr: "Henüz gittiğin bir ülke işaretlemedin.", en: "You haven't marked any visited countries yet.", de: "Du hast noch keine besuchten Länder markiert." },
  listLogin: { tr: "Listeni tutmak için giriş yap.", en: "Log in to keep your list.", de: "Melde dich an, um deine Liste zu speichern." },
  wishLegend: { tr: "Listemde", en: "On my list", de: "Auf meiner Liste" },
  err_list_full: { tr: "Listen dolu (en fazla 500 yer).", en: "Your list is full (max 500 places).", de: "Deine Liste ist voll (max. 500 Orte)." },
  cities: { tr: "Şehirler", en: "Regions", de: "Regionen" },
  citiesHint: { tr: "Bir şehre dokun: bilgiler, görülecek yerler ve tavsiyeler.", en: "Tap a region for info, places to see and tips.", de: "Tippe auf eine Region für Infos, Sehenswertes und Tipps." },
  citySearch: { tr: "Şehir ara…", en: "Search a region…", de: "Region suchen…" },
  showAll: { tr: "Tümünü göster ({n})", en: "Show all ({n})", de: "Alle anzeigen ({n})" },
  showLess: { tr: "Daha az göster", en: "Show less", de: "Weniger anzeigen" },
  noCityMatch: { tr: "Eşleşen şehir yok.", en: "No matching region.", de: "Keine passende Region." },
  citiesLoading: { tr: "Şehirler yükleniyor…", en: "Loading regions…", de: "Regionen werden geladen…" },
  backTo: { tr: "Geri · {c}", en: "Back to {c}", de: "Zurück zu {c}" },
  noCityPlaces: { tr: "Bu şehir için yer bilgisi bulunamadı.", en: "No places found for this region.", de: "Keine Orte für diese Region gefunden." },
  nearbyPlaces: { tr: "Yakındaki yerler", en: "Places nearby", de: "Orte in der Nähe" },
  regionKind: { tr: "Tür", en: "Type", de: "Art" },
  countryLabel: { tr: "Ülke", en: "Country", de: "Land" },
  tipCount: { tr: "{n} tavsiye", en: "{n} tips", de: "{n} Tipps" },
  title: { tr: "Dünya Atlası", en: "World Atlas", de: "Weltatlas" },
  subtitle: { tr: "Çevir, bir ülkeye dokun, keşfet.", en: "Spin, tap a country, explore.", de: "Drehen, Land antippen, entdecken." },
  search: { tr: "Ülke ara…", en: "Search a country…", de: "Land suchen…" },
  searchLabel: { tr: "Ülke ara", en: "Search a country", de: "Land suchen" },
  clear: { tr: "Aramayı temizle", en: "Clear search", de: "Suche löschen" },
  hint: { tr: "Sürükleyerek çevir · bir ülkeye dokun", en: "Drag to spin · tap a country", de: "Ziehen zum Drehen · Land antippen" },
  loading: { tr: "Dünya yükleniyor", en: "Loading the globe", de: "Globus wird geladen" },
  loadError: { tr: "Harita yüklenemedi. Sayfayı yenile.", en: "Map failed to load. Please refresh.", de: "Karte konnte nicht geladen werden. Bitte neu laden." },
  visitedCount: { tr: "{n} ülke gezdin", en: "{n} countries visited", de: "{n} Länder besucht" },
  visitedCountOne: { tr: "1 ülke gezdin", en: "1 country visited", de: "1 Land besucht" },
  visited: { tr: "Gidildi", en: "Visited", de: "Besucht" },
  markVisited: { tr: "✓ Gittim", en: "✓ I've been here", de: "✓ War ich schon" },
  unmarkVisited: { tr: "İşareti kaldır", en: "Remove mark", de: "Markierung entfernen" },
  markedVisited: { tr: "{c} gidildi olarak işaretlendi", en: "{c} marked as visited", de: "{c} als besucht markiert" },
  unmarked: { tr: "İşaret kaldırıldı", en: "Mark removed", de: "Markierung entfernt" },
  close: { tr: "Kapat", en: "Close", de: "Schließen" },
  about: { tr: "{c} hakkında", en: "About {c}", de: "Über {c}" },
  adminNote: { tr: "Yönetici notu", en: "Admin note", de: "Notiz des Admins" },
  addAdminNote: { tr: "Yönetici notu ekle", en: "Add admin note", de: "Admin-Notiz hinzufügen" },
  editNote: { tr: "Notu düzenle", en: "Edit note", de: "Notiz bearbeiten" },
  notePlaceholder: { tr: "Bu yer hakkında notların, favori yerlerin, tavsiyelerin…", en: "Your notes, favourite places, tips…", de: "Deine Notizen, Lieblingsorte, Tipps…" },
  cancel: { tr: "Vazgeç", en: "Cancel", de: "Abbrechen" },
  save: { tr: "Kaydet", en: "Save", de: "Speichern" },
  noteSaved: { tr: "Not kaydedildi", en: "Note saved", de: "Notiz gespeichert" },
  noteDeleted: { tr: "Not silindi", en: "Note deleted", de: "Notiz gelöscht" },
  updated: { tr: "{t} güncellendi", en: "updated {t}", de: "aktualisiert {t}" },
  summaryError: { tr: "Özet bilgi şu an yüklenemedi.", en: "Summary could not be loaded right now.", de: "Zusammenfassung konnte nicht geladen werden." },
  readMore: { tr: "Vikipedi'de devamını oku", en: "Read more on Wikipedia", de: "Weiterlesen auf Wikipedia" },
  inEnglish: { tr: "(İngilizce)", en: "", de: "(Englisch)" },
  capital: { tr: "Başkent", en: "Capital", de: "Hauptstadt" },
  population: { tr: "Nüfus", en: "Population", de: "Einwohner" },
  area: { tr: "Yüzölçümü", en: "Area", de: "Fläche" },
  continent: { tr: "Kıta", en: "Continent", de: "Kontinent" },
  languages: { tr: "Diller", en: "Languages", de: "Sprachen" },
  currency: { tr: "Para birimi", en: "Currency", de: "Währung" },
  localTime: { tr: "Yerel saat", en: "Local time", de: "Ortszeit" },
  timeZones: { tr: "{n} saat dilimi", en: "{n} time zones", de: "{n} Zeitzonen" },
  dayThere: { tr: "Şu an gündüz", en: "Daytime now", de: "Gerade Tag" },
  nightThere: { tr: "Şu an gece", en: "Night-time now", de: "Gerade Nacht" },
  places: { tr: "Görülecek yerler", en: "Places to see", de: "Sehenswürdigkeiten" },
  placesList: { tr: "Görülecek yerler listesi", en: "List of places to see", de: "Liste der Sehenswürdigkeiten" },
  noPlaces: { tr: "Bu ülke için yer bilgisi bulunamadı.", en: "No places found for this country.", de: "Keine Orte für dieses Land gefunden." },
  sources: { tr: "Bilgiler ve görseller Vikipedi ve Wikidata'dan (CC BY-SA / CC0) otomatik alınır.", en: "Info and images are fetched from Wikipedia and Wikidata (CC BY-SA / CC0).", de: "Infos und Bilder stammen aus Wikipedia und Wikidata (CC BY-SA / CC0)." },
  tips: { tr: "Gezginlerin tavsiyeleri", en: "Travellers' tips", de: "Tipps von Reisenden" },
  tipPrompt: { tr: "{c} gezdin mi? Tavsiyeni bırak, diğer gezginlere yol göster.", en: "Been to {c}? Leave a tip for other travellers.", de: "Warst du in {c}? Hinterlasse einen Tipp für andere Reisende." },
  rating: { tr: "Puan:", en: "Rating:", de: "Bewertung:" },
  stars: { tr: "{n} yıldız", en: "{n} stars", de: "{n} Sterne" },
  starsOf5: { tr: "5 üzerinden {n} yıldız", en: "{n} out of 5 stars", de: "{n} von 5 Sternen" },
  tipPlaceholder: { tr: "Nereyi gezmeli, ne yemeli, nelere dikkat etmeli?", en: "Where to go, what to eat, what to watch out for?", de: "Wohin, was essen, worauf achten?" },
  tipLabel: { tr: "Tavsiyen", en: "Your tip", de: "Dein Tipp" },
  publish: { tr: "Yayınla", en: "Publish", de: "Veröffentlichen" },
  sending: { tr: "Gönderiliyor…", en: "Sending…", de: "Wird gesendet…" },
  tipPublished: { tr: "Tavsiyen yayınlandı, teşekkürler!", en: "Your tip is live, thanks!", de: "Dein Tipp ist online, danke!" },
  noTips: { tr: "Henüz tavsiye yok. İlk yazan sen ol!", en: "No tips yet. Be the first!", de: "Noch keine Tipps. Sei der Erste!" },
  tipsUnavailable: { tr: "Yorumlar şu an yüklenemiyor. Biraz sonra tekrar dene.", en: "Comments can't be loaded right now. Try again later.", de: "Kommentare können gerade nicht geladen werden." },
  loginToTip: { tr: "Tavsiye yazmak için giriş yap.", en: "Log in to write a tip.", de: "Melde dich an, um einen Tipp zu schreiben." },
  confirmDelete: { tr: "Bu yorum silinsin mi?", en: "Delete this comment?", de: "Diesen Kommentar löschen?" },
  deleteComment: { tr: "{n} adlı kişinin yorumunu sil", en: "Delete comment by {n}", de: "Kommentar von {n} löschen" },
  commentDeleted: { tr: "Yorum silindi", en: "Comment deleted", de: "Kommentar gelöscht" },
  justNow: { tr: "az önce", en: "just now", de: "gerade eben" },
  login: { tr: "Giriş yap", en: "Log in", de: "Anmelden" },
  register: { tr: "Kayıt ol", en: "Sign up", de: "Registrieren" },
  logout: { tr: "Çıkış yap", en: "Log out", de: "Abmelden" },
  loggedOut: { tr: "Çıkış yapıldı", en: "Logged out", de: "Abgemeldet" },
  welcome: { tr: "Hoş geldin, {n}!", en: "Welcome, {n}!", de: "Willkommen, {n}!" },
  username: { tr: "Kullanıcı adı", en: "Username", de: "Benutzername" },
  password: { tr: "Şifre", en: "Password", de: "Passwort" },
  password2: { tr: "Şifre (tekrar)", en: "Password (again)", de: "Passwort (wiederholen)" },
  usernameHint: { tr: "3–20 karakter: harf, rakam, _ veya .", en: "3–20 chars: letters, digits, _ or .", de: "3–20 Zeichen: Buchstaben, Ziffern, _ oder ." },
  passwordHint: { tr: "En az 8 karakter", en: "At least 8 characters", de: "Mindestens 8 Zeichen" },
  passwordMismatch: { tr: "Şifreler aynı değil.", en: "Passwords don't match.", de: "Passwörter stimmen nicht überein." },
  noAccount: { tr: "Hesabın yok mu?", en: "No account?", de: "Kein Konto?" },
  haveAccount: { tr: "Zaten hesabın var mı?", en: "Already have an account?", de: "Schon ein Konto?" },
  working: { tr: "Bekle…", en: "Please wait…", de: "Bitte warten…" },
  email: { tr: "E-posta", en: "Email", de: "E-Mail" },
  emailHint: { tr: "Şifreni unutursan sıfırlama bağlantısı buraya gelir.", en: "We'll send a reset link here if you forget your password.", de: "Hierhin senden wir einen Link, falls du dein Passwort vergisst." },
  userOrEmail: { tr: "Kullanıcı adı veya e-posta", en: "Username or email", de: "Benutzername oder E-Mail" },
  forgot: { tr: "Şifremi unuttum", en: "Forgot password?", de: "Passwort vergessen?" },
  forgotTitle: { tr: "Şifreni sıfırla", en: "Reset your password", de: "Passwort zurücksetzen" },
  forgotText: { tr: "Hesabına kayıtlı e-postayı yaz, sana sıfırlama bağlantısı gönderelim.", en: "Enter your account email and we'll send you a reset link.", de: "Gib die E-Mail deines Kontos ein, wir senden dir einen Link." },
  sendLink: { tr: "Bağlantı gönder", en: "Send link", de: "Link senden" },
  linkSent: { tr: "Bu e-postaya kayıtlı bir hesap varsa sıfırlama bağlantısı gönderildi. Gelen kutunu (ve spam klasörünü) kontrol et.", en: "If an account uses this email, a reset link is on its way. Check your inbox (and spam).", de: "Falls ein Konto diese E-Mail nutzt, ist ein Link unterwegs. Prüfe auch den Spam-Ordner." },
  newPassword: { tr: "Yeni şifre", en: "New password", de: "Neues Passwort" },
  setNewPassword: { tr: "Yeni şifre belirle", en: "Set a new password", de: "Neues Passwort festlegen" },
  passwordChanged: { tr: "Şifren değişti, giriş yapıldı.", en: "Password changed, you're logged in.", de: "Passwort geändert, du bist angemeldet." },
  backToLogin: { tr: "Girişe dön", en: "Back to log in", de: "Zurück zur Anmeldung" },
  addEmail: { tr: "E-posta ekle", en: "Add email", de: "E-Mail hinzufügen" },
  addEmailTitle: { tr: "Hesabına e-posta ekle", en: "Add an email to your account", de: "E-Mail zum Konto hinzufügen" },
  addEmailText: { tr: "Şifreni unutursan sıfırlayabilmen için. Onay için mevcut şifreni yaz.", en: "So you can reset your password if you forget it. Confirm with your current password.", de: "Damit du dein Passwort zurücksetzen kannst. Bestätige mit deinem aktuellen Passwort." },
  currentPassword: { tr: "Mevcut şifre", en: "Current password", de: "Aktuelles Passwort" },
  emailSaved: { tr: "E-posta kaydedildi", en: "Email saved", de: "E-Mail gespeichert" },
  account: { tr: "Hesap", en: "Account", de: "Konto" },
  admin: { tr: "Yönetici", en: "Admin", de: "Admin" },
  language: { tr: "Dil", en: "Language", de: "Sprache" },
  dayNight: { tr: "Gece / gündüz", en: "Day / night", de: "Tag / Nacht" },
  dayNightOn: { tr: "Gerçek gece-gündüz açık", en: "Real day-night on", de: "Echter Tag-Nacht an" },
  dayNightOff: { tr: "Her yer gündüz", en: "Always daylight", de: "Immer Tag" },
  serverDown: { tr: "Sunucuya ulaşılamadı.", en: "Could not reach the server.", de: "Server nicht erreichbar." },
  genericError: { tr: "Bir hata oluştu.", en: "Something went wrong.", de: "Etwas ist schiefgelaufen." },
  // sunucu hata kodları
  err_bad_country: { tr: "Geçersiz ülke kodu.", en: "Invalid country code.", de: "Ungültiger Ländercode." },
  err_auth_required: { tr: "Bu işlem için giriş yapmalısın.", en: "Please log in first.", de: "Bitte zuerst anmelden." },
  err_admin_required: { tr: "Bu işlem için yönetici olmalısın.", en: "Admins only.", de: "Nur für Admins." },
  err_csrf: { tr: "Oturum doğrulanamadı, sayfayı yenile.", en: "Session check failed, please refresh.", de: "Sitzung ungültig, bitte neu laden." },
  err_too_short: { tr: "Yorum çok kısa.", en: "Comment is too short.", de: "Kommentar zu kurz." },
  err_too_many_links: { tr: "Yorumda çok fazla bağlantı var.", en: "Too many links in the comment.", de: "Zu viele Links im Kommentar." },
  err_rate: { tr: "Çok hızlı gidiyorsun. Birkaç dakika sonra tekrar dene.", en: "Slow down a bit. Try again in a few minutes.", de: "Etwas langsamer. Versuche es in ein paar Minuten." },
  err_bad_login: { tr: "Kullanıcı adı veya şifre yanlış.", en: "Wrong username or password.", de: "Falscher Benutzername oder Passwort." },
  err_bad_username: { tr: "Kullanıcı adı 3–20 karakter olmalı: harf, rakam, _ veya .", en: "Username must be 3–20 chars: letters, digits, _ or .", de: "Benutzername: 3–20 Zeichen, Buchstaben, Ziffern, _ oder ." },
  err_weak_password: { tr: "Şifre en az 8 karakter olmalı.", en: "Password must be at least 8 characters.", de: "Passwort muss mindestens 8 Zeichen haben." },
  err_username_taken: { tr: "Bu kullanıcı adı alınmış.", en: "That username is taken.", de: "Benutzername ist vergeben." },
  err_bad_email: { tr: "Geçerli bir e-posta adresi yaz.", en: "Please enter a valid email address.", de: "Bitte gib eine gültige E-Mail-Adresse ein." },
  err_email_taken: { tr: "Bu e-posta adresiyle zaten bir hesap var.", en: "An account with this email already exists.", de: "Mit dieser E-Mail gibt es bereits ein Konto." },
  err_bad_token: { tr: "Bağlantı geçersiz veya süresi dolmuş. Yeni bağlantı iste.", en: "This link is invalid or expired. Request a new one.", de: "Link ungültig oder abgelaufen. Fordere einen neuen an." },
  err_bad_password: { tr: "Şifre yanlış.", en: "Wrong password.", de: "Falsches Passwort." },
  err_forbidden: { tr: "Bu işlem için yetkin yok.", en: "You can't do that.", de: "Keine Berechtigung." },
} as const;

export type Key = keyof typeof dict;

function detect(): Lang {
  try {
    const saved = localStorage.getItem("dunya-lang");
    if (saved === "tr" || saved === "en" || saved === "de") return saved;
  } catch {
    /* gizli sekme */
  }
  const nav = (navigator.language || "tr").slice(0, 2);
  return nav === "tr" ? "tr" : nav === "de" ? "de" : nav === "en" ? "en" : "tr";
}

interface Ctx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: Key, vars?: Record<string, string | number>) => string;
}

const I18n = createContext<Ctx>({ lang: "tr", setLang: () => {}, t: (k) => k });

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(detect);
  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem("dunya-lang", lang);
    } catch {
      /* gizli sekme */
    }
  }, [lang]);
  const t = useCallback(
    (key: Key, vars?: Record<string, string | number>) => {
      let s: string = dict[key]?.[lang] ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
      return s;
    },
    [lang],
  );
  const value = useMemo(() => ({ lang, setLang: setLangState, t }), [lang, t]);
  return <I18n.Provider value={value}>{children}</I18n.Provider>;
}

export const useI18n = () => useContext(I18n);
export const hasKey = (k: string): k is Key => k in dict;
