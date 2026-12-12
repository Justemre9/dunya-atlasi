/** Güneşin dik geldiği nokta (yaklaşık, ±0.5°) ve bir konumda güneşin yüksekliği */
const RAD = Math.PI / 180;

export function subsolarPoint(date = new Date()): { lat: number; lng: number } {
  const n = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / 86400000; // J2000'den beri gün
  const L = (280.46 + 0.9856474 * n) % 360;
  const g = ((357.528 + 0.9856003 * n) % 360) * RAD;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;
  const eps = (23.439 - 0.0000004 * n) * RAD;
  const decl = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)) / RAD;
  const gmst = (280.46061837 + 360.98564736629 * n) % 360;
  let lng = ra - gmst;
  lng = ((((lng + 180) % 360) + 360) % 360) - 180;
  return { lat: decl / RAD, lng };
}

/** Güneşin ufuktan yüksekliği (derece); > 0 gündüz */
export function sunElevation(lat: number, lng: number, date = new Date()) {
  const s = subsolarPoint(date);
  const cosZ =
    Math.sin(lat * RAD) * Math.sin(s.lat * RAD) + Math.cos(lat * RAD) * Math.cos(s.lat * RAD) * Math.cos((lng - s.lng) * RAD);
  return 90 - Math.acos(Math.max(-1, Math.min(1, cosZ))) / RAD;
}
