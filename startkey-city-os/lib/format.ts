export const trLower = (s: string) => s.toLocaleLowerCase("tr-TR");
export const trUpper = (s: string) => s.toLocaleUpperCase("tr-TR");

export const tl = (n: number) =>
  new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 }).format(
    Math.round(n),
  );

export const tlShort = (n: number) => {
  if (n >= 1e6) return `${(n / 1e6).toLocaleString("tr-TR", { maximumFractionDigits: 2 })} Mn ₺`;
  if (n >= 1e3) return `${(n / 1e3).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} bin ₺`;
  return `${Math.round(n)} ₺`;
};

export const priceLabel = (price: number, type: "satilik" | "kiralik") =>
  type === "kiralik" ? `${tl(price)} / ay` : tl(price);

export const pct = (x: number, digits = 0) => {
  const v = (Math.abs(x) * 100).toLocaleString("tr-TR", { maximumFractionDigits: digits });
  return `${x < 0 && v !== "0" ? "-" : ""}%${v}`;
};

export const hm = (d: Date | string) =>
  new Date(d).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" });

export const startOfDay = (d: Date | string) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};

export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};

export const sameDay = (a: Date | string, b: Date | string) =>
  startOfDay(a).getTime() === startOfDay(b).getTime();

export const daysBetween = (a: Date | string, b: Date | string) =>
  Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86400000);

export const dayLabel = (d: Date | string, now = new Date()) => {
  const diff = daysBetween(now, d);
  if (diff === 0) return "Bugün";
  if (diff === 1) return "Yarın";
  if (diff === -1) return "Dün";
  return new Date(d).toLocaleDateString("tr-TR", { weekday: "short", day: "numeric", month: "short" });
};

export const dateLong = (d: Date | string) =>
  new Date(d).toLocaleDateString("tr-TR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export const relTime = (d: Date | string, now = new Date()) => {
  const mins = Math.round((now.getTime() - new Date(d).getTime()) / 60000);
  if (mins < 1) return "şimdi";
  if (mins < 60) return `${mins} dk önce`;
  const h = Math.round(mins / 60);
  if (h < 24) return `${h} sa önce`;
  const days = Math.round(h / 24);
  if (days < 14) return `${days} gün önce`;
  if (days < 60) return `${Math.round(days / 7)} hafta önce`;
  return `${Math.round(days / 30)} ay önce`;
};

let counter = 0;
export const uid = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export const cap = (s: string) => (s ? s.charAt(0).toLocaleUpperCase("tr-TR") + s.slice(1) : s);

export const maskPhone = (p: string) => {
  const digits = p.replace(/\D/g, "");
  if (digits.length < 7) return p;
  return `${digits.slice(0, 4)} *** ** ${digits.slice(-2)}`;
};

/** Türkçe bulunma eki: Bostanlı'da, Mavişehir'de, Alsancak'ta, Evka-3'te */
export const loc = (name: string) => {
  const n = trLower(name.trim());
  const digitEnd: Record<string, string> = { "0": "da", "1": "de", "2": "de", "3": "te", "4": "te", "5": "te", "6": "da", "7": "de", "8": "de", "9": "da" };
  const last = n.slice(-1);
  if (digitEnd[last]) return `${name}'${digitEnd[last]}`;
  const vowels = n.match(/[aıoueiöü]/g);
  const v = vowels ? vowels[vowels.length - 1] : "a";
  const back = "aıou".includes(v);
  const hard = "çfhkpsşt".includes(last);
  return `${name}'${hard ? "t" : "d"}${back ? "a" : "e"}`;
};
