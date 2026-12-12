import type { Comment, CountryData, Note, Overview, User } from "./types";

const BASE = "api/index.php";
let csrf: string | null = null;

/** message: sunucunun Türkçe mesajı, code: arayüzde çevrilecek anahtar */
export class ApiError extends Error {
  constructor(message: string, public code: string = "") {
    super(message);
  }
}

async function request<T>(action: string, init?: { method?: "GET" | "POST"; body?: unknown; query?: Record<string, string> }): Promise<T> {
  const params = new URLSearchParams({ action, ...(init?.query ?? {}) });
  let res: Response;
  try {
    res = await fetch(`${BASE}?${params}`, {
      method: init?.method ?? "GET",
      credentials: "same-origin",
      headers: {
        ...(init?.method === "POST" ? { "Content-Type": "application/json" } : {}),
        ...(csrf ? { "X-CSRF-Token": csrf } : {}),
      },
      body: init?.body ? JSON.stringify(init.body) : undefined,
    });
  } catch {
    throw new ApiError("Sunucuya ulaşılamadı.", "serverDown");
  }
  if (!(res.headers.get("content-type") ?? "").includes("application/json")) throw new ApiError("Sunucu yanıt vermiyor.", "serverDown");
  const data = await res.json();
  if (!res.ok) throw new ApiError(data?.error ?? "Bir hata oluştu.", data?.code ?? "");
  if (data && typeof data === "object" && "csrf" in data) csrf = data.csrf ?? null;
  return data as T;
}

type Session = { user: User | null; csrf: string | null };

export const api = {
  overview: () => request<Overview>("overview"),
  country: (code: string) => request<CountryData>("country", { query: { code } }),
  register: (username: string, email: string, password: string, website: string) =>
    request<Session>("register", { method: "POST", body: { username, email, password, website } }),
  forgot: (email: string, lang: string) => request<{ ok: true }>("forgot", { method: "POST", body: { email, lang } }),
  reset: (token: string, password: string) => request<Session>("reset", { method: "POST", body: { token, password } }),
  setEmail: (email: string, password: string) => request<{ ok: true; user: User }>("email", { method: "POST", body: { email, password } }),
  login: (username: string, password: string) => request<Session>("login", { method: "POST", body: { username, password } }),
  logout: () => request<Session>("logout", { method: "POST", body: {} }),
  comment: (input: { code: string; body: string; rating: number | null }) =>
    request<{ ok: true; comment: Comment }>("comment", { method: "POST", body: input }),
  deleteComment: (id: number) => request<{ ok: true }>("delete_comment", { method: "POST", body: { id } }),
  setWish: (code: string, wish: boolean) => request<{ ok: true }>("wish", { method: "POST", body: { code, wish } }),
  setVisited: (code: string, visited: boolean) => request<{ ok: true }>("visited", { method: "POST", body: { code, visited } }),
  saveNote: (code: string, body: string) => request<{ ok: true; note: Note | null }>("note", { method: "POST", body: { code, body } }),
};
