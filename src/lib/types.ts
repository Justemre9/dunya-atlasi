import type { Feature, Geometry } from "geojson";
import type { Lang } from "./i18n";

export interface CountryMeta {
  code: string;
  names: Record<Lang, string>;
  official: Record<Lang, string>;
  wiki: string | null;
  qid: string | null;
  flag: string;
  capital: string[];
  region: string;
  subregion: string;
  languages: string[];
  currencies: { code: string; symbol: string }[];
  area: number | null;
  latlng: [number, number] | null;
  landlocked: boolean;
}

export type CountryFeature = Feature<Geometry, { name: string; code: string | null }>;

/** İl / eyalet (Natural Earth admin-1) */
export interface RegionProps {
  cc: string;
  code: string;
  tr: string;
  en: string;
  de: string;
  qid: string | null;
  type: string;
  lat: number | null;
  lng: number | null;
  /** sınırlayıcı kutunun köşegeni (derece) — kamera yüksekliği ve arama yarıçapı için */
  span: number;
}
export type RegionFeature = Feature<Geometry, RegionProps>;

export interface User {
  id: number;
  username: string;
  admin: boolean;
  hasEmail: boolean;
}

export interface Overview {
  visited: string[];
  /** gitmek istenen yerler: ülke ("JP") veya şehir ("JP-13") */
  wishlist: string[];
  commentCounts: Record<string, number>;
  notes: string[];
  user: User | null;
  csrf: string | null;
}

export interface Comment {
  id: number;
  userId: number | null;
  name: string;
  body: string;
  rating: number | null;
  createdAt: string;
}

export interface Note {
  body: string;
  updatedAt: string;
}

export interface CountryData {
  code: string;
  visited: boolean;
  note: Note | null;
  comments: Comment[];
  regionCounts?: Record<string, number>;
  regionNotes?: string[];
}
