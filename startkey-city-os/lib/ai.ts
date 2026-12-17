// ─────────────────────────────────────────────────────────────
// YEREL AI MOTORU (API anahtarı gerektirmez)
//  • QR asistanı için bağlam farkındalıklı Türkçe yanıtlar
//  • İlan metni (SEO) + Instagram Reels senaryosu fabrikası
//  • Saha notu → yapılandırılmış geri bildirim
//  • Mülk sahibi haftalık raporu
// .env.local içine ANTHROPIC_API_KEY eklenirse sohbet/ilan/reels
// metinleri /api/ai üzerinden Claude ile üretilir; bu dosya yedektir.
// ─────────────────────────────────────────────────────────────
import { OFFICE } from "./config";
import { cap, loc, pct, tl, tlShort, trLower, trUpper, priceLabel, daysBetween } from "./format";
import type { Agent, Appointment, FeedbackReport, Property } from "./types";

const typeWord = (p: Property) => (p.type === "satilik" ? "satılık" : "kiralık");
const ppm2 = (p: Property) => p.price / p.grossM2;

function marketPhrase(p: Property) {
  const diff = ppm2(p) / p.marketPricePerM2 - 1;
  if (p.type === "kiralik") return "bölgedeki benzer kiralık dairelerle uyumlu";
  if (diff < -0.03) return `${p.neighborhood} emsallerinin yaklaşık %${Math.round(-diff * 100)} altında; fırsat sayılabilecek bir fiyat`;
  if (diff <= 0.03) return `${p.neighborhood} emsalleriyle uyumlu, gerçekçi bir fiyat`;
  return `konumu ve özellikleri düşünüldüğünde bölgenin üst segmentinde`;
}

// ── 1) QR Asistanı ───────────────────────────────────────────
type Intent =
  | "greeting" | "price" | "bargain" | "dues" | "credit" | "size" | "rooms" | "facade" | "transport"
  | "deed" | "floor" | "age" | "heating" | "parking" | "features" | "furnished" | "visit" | "owner" | "thanks";

const INTENTS: { k: Intent; re: RegExp }[] = [
  { k: "greeting", re: /^(merhaba|selam|iyi günler|günaydın|iyi akşamlar|slm)\b/ },
  { k: "thanks", re: /teşekkür|sağ ol|sagol|eyvallah/ },
  { k: "bargain", re: /pazarlık|indirim|son fiyat|düşer mi|inebilir|iner mi|esneklik/ },
  { k: "price", re: /fiyat|kaç para|ne kadar|kaça|kaç tl|ücret|kirası/ },
  { k: "dues", re: /aidat/ },
  { k: "credit", re: /kredi|banka|ipotek/ },
  { k: "size", re: /m2|m²|metrekare|kaç metre|büyüklük|geniş mi|küçük mü/ },
  { k: "rooms", re: /kaç oda|oda sayısı|salon|kaç artı|yatak odası/ },
  { k: "facade", re: /cephe|güneş|manzara|ışık|aydınlık|deniz gör|güney|kuzey/ },
  { k: "transport", re: /ulaşım|metro|tramvay|otobüs|iskele|vapur|okul|market|hastane|yakın|uzak|merkez/ },
  { k: "deed", re: /tapu|iskan|iskân|kat mülkiyet|irtifak|hisse/ },
  { k: "floor", re: /kaçıncı kat|kat kaç|kaçta|asansör|giriş kat|bahçe kat/ },
  { k: "age", re: /bina yaşı|kaç yaşında|yeni mi|deprem|eski mi|yapım yılı|kaç yıllık/ },
  { k: "heating", re: /ısınma|doğalgaz|kombi|klima|yerden ısıtma/ },
  { k: "parking", re: /otopark|park yeri|araç|araba park/ },
  { k: "furnished", re: /eşya|mobilya/ },
  { k: "features", re: /özellik|site|havuz|güvenlik|balkon|mutfak|banyo/ },
  { k: "owner", re: /sahibi|sahibinden|komisyon|hizmet bedeli/ },
  { k: "visit", re: /randevu|görmek|göreb|gezmek|gezeb|bakmak|bakab|gelebilir|gelmek|ziyaret|müsait|yerinde|içini|ne zaman/ },
];

export function detectIntents(q: string): Intent[] {
  const t = trLower(q);
  return INTENTS.filter((i) => i.re.test(t)).map((i) => i.k);
}

export function welcomeMessage(p: Property, agent: Agent) {
  return `Merhaba, Startkey City dijital asistanına hoş geldiniz. Şu anda ${loc(p.neighborhood)}ki ${p.grossM2} m² ${p.rooms} ${typeWord(
    p,
  )} dairenin önündesiniz. Fiyat, aidat, kredi uygunluğu, ulaşım veya tapu durumu gibi her şeyi sorabilirsiniz. Dilerseniz danışmanımız ${agent.name} ile hemen yerinde görme randevusu da ayarlayabilirim.`;
}

export function answerQuestion(p: Property, agent: Agent, q: string): { text: string; wantsBooking: boolean } {
  const intents = detectIntents(q);
  const parts: string[] = [];
  const add = (s: string) => parts.push(s);

  for (const i of intents) {
    switch (i) {
      case "greeting":
        add("Merhaba, hoş geldiniz.");
        break;
      case "thanks":
        add("Rica ederim, ne zaman isterseniz buradayım.");
        break;
      case "price":
        add(
          p.type === "satilik"
            ? `Dairenin satış fiyatı ${tl(p.price)}. Brüt m² başına yaklaşık ${tl(ppm2(p))} ediyor; bu ${marketPhrase(p)}.`
            : `Aylık kira bedeli ${tl(p.price)}${p.dues ? `, aidat ${tl(p.dues)}` : ""}. Fiyat ${marketPhrase(p)}.`,
        );
        break;
      case "bargain":
        add(
          `Fiyat konusunu mülk sahibiyle doğrudan danışmanımız ${agent.name} yürütüyor. Daireyi gördükten sonra ciddi bir teklifiniz olursa en iyi şekilde iletir; gezmeden önce rakam konuşmak sağlıklı olmuyor.`,
        );
        break;
      case "dues":
        add(
          p.dues
            ? `Aylık aidat ${tl(p.dues)}.${p.features.some((f) => /site|havuz|güvenlik/i.test(f)) ? " Site imkânları (güvenlik, ortak alan bakımı vb.) bu tutara dahil." : " Bina giderleri ve ortak alan temizliğini kapsıyor."}`
            : "Bu dairede düzenli bir aidat bulunmuyor.",
        );
        break;
      case "credit":
        add(
          p.creditEligible
            ? `Evet, daire konut kredisine uygun. ${p.deedStatus} olduğu için bankalar ekspertizde sorun çıkarmıyor. İsterseniz danışmanımız anlaşmalı bankalardan ön onay sürecinde de yardımcı olur.`
            : `Bu daire şu an konut kredisine uygun değil (${p.deedStatus}). Peşin alım ya da farklı finansman seçeneklerini danışmanımızla konuşabilirsiniz.`,
        );
        break;
      case "size":
        add(`Daire ${p.grossM2} m² brüt, ${p.netM2} m² net kullanım alanına sahip ve ${p.rooms} planlı.`);
        break;
      case "rooms":
        add(`Daire ${p.rooms} planlı; ${p.netM2} m² net alanla odalar ferah kullanılabiliyor.`);
        break;
      case "facade":
        add(`Daire ${p.facade} cepheli${p.view ? `, ${p.view}` : ""}. Gün boyu iyi ışık alıyor.`);
        break;
      case "transport":
        add(`Ulaşım ve çevre açısından güçlü bir konum: ${p.transport.join(", ")}.`);
        break;
      case "deed":
        add(`Tapu durumu: ${p.deedStatus}. Satış sürecinde tüm evraklar ofisimizce kontrol edilerek ilerleniyor.`);
        break;
      case "floor":
        add(
          `Daire ${p.floor}. katta${p.features.some((f) => /asansör/i.test(f)) ? ", binada asansör mevcut" : "; binada asansör bulunmuyor"}.`,
        );
        break;
      case "age":
        add(
          p.buildingAge <= 3
            ? `Bina yeni (${p.buildingAge === 0 ? "sıfır" : `${p.buildingAge} yaşında`}), güncel deprem yönetmeliğine göre inşa edildi.`
            : `Bina ${p.buildingAge} yaşında${p.buildingAge <= 20 ? ", 2000 sonrası yönetmeliğe göre yapılmış" : ""}. Detaylı yapı bilgisini yerinde danışmanımız paylaşabilir.`,
        );
        break;
      case "heating":
        add(`Isınma: ${p.heating}.`);
        break;
      case "parking":
        add(
          p.features.some((f) => /otopark/i.test(f))
            ? `Evet, ${p.features.find((f) => /otopark/i.test(f))?.toLocaleLowerCase("tr-TR")} mevcut.`
            : "Binanın kapalı otoparkı yok; çevrede cadde üzeri park imkânı bulunuyor.",
        );
        break;
      case "furnished":
        add(p.furnished ? "Daire eşyalı olarak sunuluyor." : "Daire eşyasız; boş teslim ediliyor.");
        break;
      case "features":
        add(`Öne çıkan özellikler: ${p.features.join(", ")}.`);
        break;
      case "owner":
        add(
          `Daire ${OFFICE.name} yetkisiyle pazarlanıyor; süreç sözleşmeli ve şeffaf ilerliyor. Hizmet bedeli detaylarını danışmanımız yer gösterme sırasında yazılı olarak paylaşır.`,
        );
        break;
      case "visit":
        add("Hemen sizin için uygun saatleri kontrol ediyorum. Aşağıdan size en uygun günü seçin.");
        break;
    }
  }

  const wantsBooking = intents.includes("visit");
  if (parts.length === 0) {
    parts.push(
      `Bu konuda en doğru bilgiyi danışmanımız ${agent.name} verebilir. Kısaca özetlersem: ${loc(p.neighborhood)} ${p.grossM2} m² ${p.rooms}, ${priceLabel(
        p.price,
        p.type,
      )}, ${p.creditEligible ? "krediye uygun" : "peşin satış"}. İsterseniz yerinde görmek için randevu ayarlayabilirim.`,
    );
  } else if (!wantsBooking && !intents.includes("thanks") && Math.random() < 0.6) {
    parts.push("Daireyi yerinde görmek isterseniz bugün ya da önümüzdeki günler için hemen randevu ayarlayabilirim.");
  }
  return { text: parts.join(" "), wantsBooking };
}

// ── 2) İlan & Sosyal Medya Fabrikası ─────────────────────────
export interface ListingInput {
  type: "satilik" | "kiralik";
  district: string;
  neighborhood: string;
  rooms: string;
  grossM2: number;
  netM2: number;
  price: number;
  dues: number;
  floor: string;
  buildingAge: number;
  heating: string;
  facade: string;
  view?: string;
  creditEligible: boolean;
  deedStatus: string;
  features: string[];
  transport: string[];
  furnished?: boolean;
  extra?: string;
}

export function generateListing(i: ListingInput) {
  const tw = i.type === "satilik" ? "SATILIK" : "KİRALIK";
  const hooks: string[] = [];
  if (i.view && /deniz/i.test(i.view)) hooks.push("DENİZ MANZARALI");
  if (i.transport.some((t) => /metro|tramvay|iskele/i.test(t))) hooks.push("ULAŞIMA YAKIN");
  if (i.type === "satilik" && i.creditEligible) hooks.push("KREDİYE UYGUN");
  if (i.buildingAge <= 3) hooks.push("SIFIR BİNADA");
  if (i.features.some((f) => /site|havuz/i.test(f))) hooks.push("SİTE İÇİNDE");
  if (i.furnished) hooks.push("EŞYALI");

  const title = trUpper(
    `${loc(i.neighborhood)} ${hooks.slice(0, 2).join(" ")} ${i.rooms} ${i.grossM2} m² ${tw} DAİRE`,
  ).replace(/\s+/g, " ");

  const body = [
    `${OFFICE.name} güvencesiyle ${i.district} ${loc(i.neighborhood)}, ${i.facade} cepheli${i.view ? `, ${i.view.toLocaleLowerCase("tr-TR")}` : ""} ${i.rooms} ${i.type === "satilik" ? "satılık" : "kiralık"} dairemizi beğeninize sunuyoruz.`,
    "",
    "DAİRE ÖZELLİKLERİ",
    `• ${i.grossM2} m² brüt / ${i.netM2} m² net kullanım alanı, ${i.rooms} plan`,
    `• ${i.floor}. kat, bina yaşı: ${i.buildingAge === 0 ? "sıfır" : i.buildingAge}`,
    `• Isınma: ${i.heating}`,
    ...i.features.map((f) => `• ${f}`),
    i.dues ? `• Aidat: ${tl(i.dues)}` : "",
    "",
    "KONUM & ULAŞIM",
    ...i.transport.map((t) => `• ${t}`),
    "",
    "TAPU & FİNANSMAN",
    `• Tapu durumu: ${i.deedStatus}`,
    i.type === "satilik" ? `• ${i.creditEligible ? "Konut kredisine uygundur" : "Krediye uygun değildir, peşin satış"}` : `• ${i.furnished ? "Eşyalı" : "Eşyasız"} teslim`,
    "",
    `FİYAT: ${priceLabel(i.price, i.type)}`,
    i.extra ? `\nNOT: ${i.extra}` : "",
    "",
    `Dairenin brandasındaki QR kodu okutarak 7/24 bilgi alabilir, uygun saatlerden anında yer gösterme randevusu oluşturabilirsiniz.`,
    `Detaylı bilgi ve randevu için: ${OFFICE.phone}`,
    "",
    `Anahtar kelimeler: ${i.neighborhood} ${i.type === "satilik" ? "satılık" : "kiralık"} daire, ${i.district} ${i.rooms}, İzmir ${i.type === "satilik" ? "satılık" : "kiralık"} ev${i.creditEligible ? ", krediye uygun daire" : ""}${i.view ? `, ${i.view.toLocaleLowerCase("tr-TR")}` : ""}`,
  ]
    .filter((l, idx, arr) => !(l === "" && arr[idx - 1] === ""))
    .join("\n");

  return { title, body };
}

export function generateReels(i: ListingInput) {
  const price = i.type === "satilik" ? tlShort(i.price) : `${tlShort(i.price)}/ay`;
  const best =
    i.view && /deniz/i.test(i.view)
      ? "balkondan deniz"
      : i.features.find((f) => /havuz|bahçe|teras|ebeveyn/i.test(f))?.toLocaleLowerCase("tr-TR") ?? "aydınlık salon";
  const hooks = [
    `${loc(i.neighborhood)} ${price} fiyatla ${i.rooms}! Sonuna kadar izle.`,
    `${loc(i.neighborhood)} ev arayanlar: bu ilan yarın olmayabilir.`,
    `Kapıyı açınca ilk göreceğin şey: ${best}.`,
  ];
  const script = [
    { t: "0–3 sn", shot: `Kapı açılışı → hızlı geçişle ${best} planı`, text: hooks[0], voice: hooks[0] },
    {
      t: "3–7 sn",
      shot: "Salon + mutfak, gimbal ile akıcı yürüyüş",
      text: `${i.grossM2} m² • ${i.rooms} • ${i.floor}. kat`,
      voice: `${i.grossM2} metrekare, ${i.rooms}, ${i.facade} cephe.`,
    },
    {
      t: "7–11 sn",
      shot: "Yatak odaları, banyo, öne çıkan detay yakın plan",
      text: i.features.slice(0, 3).join(" • "),
      voice: i.transport[0] ? `${i.transport[0]}.` : "Ulaşımı çok kolay bir konumda.",
    },
    {
      t: "11–15 sn",
      shot: "Dış cephe / branda üzerindeki QR kod yakın plan, logo",
      text: `${price} • Brandadaki QR'ı okut, hemen randevu al`,
      voice: `Fiyat ${price}. Brandadaki QR kodu okut, aynı gün gezelim.`,
    },
  ];
  const caption = `${loc(i.neighborhood)} ${i.rooms} ${i.type === "satilik" ? "satılık" : "kiralık"} daire\n${i.grossM2} m² • ${price}${
    i.creditEligible && i.type === "satilik" ? " • Krediye uygun" : ""
  }\nRandevu: ${OFFICE.phone} ya da brandadaki QR kod.`;
  const tags = [
    "#izmir",
    `#${trLower(i.neighborhood).replace(/\s/g, "")}`,
    `#${trLower(i.district).replace(/\s/g, "")}`,
    i.type === "satilik" ? "#satılıkdaire" : "#kiralıkdaire",
    "#izmiremlak",
    "#startkeycity",
    "#emlak",
  ];
  return { hooks, script, caption, tags, music: "Trend, sakin tempolu lo-fi / deep house (telifsiz kütüphaneden)" };
}

/** Sekreterin yapıştırdığı ham ilan notunu form alanlarına çevirir */
export function parseRawListing(raw: string): Partial<ListingInput> {
  const t = trLower(raw);
  const out: Partial<ListingInput> = {};
  const rooms = t.match(/(\d)\s*\+\s*(\d)/);
  if (rooms) out.rooms = `${rooms[1]}+${rooms[2]}`;
  const m2 = Array.from(t.matchAll(/(\d{2,3})\s*(m2|m²|metrekare)/g)).map((m) => +m[1]);
  if (m2.length) {
    out.grossM2 = Math.max(...m2);
    out.netM2 = m2.length > 1 ? Math.min(...m2) : Math.round(out.grossM2 * 0.88);
  }
  const price = t.match(/(\d+(?:[.,]\d+)?)\s*(milyon|mn|m)(?![a-zçğıöşü²\d])/);
  const priceK = t.match(/(\d+(?:[.,]\d+)?)\s*(bin|k)\b/);
  if (price) out.price = parseFloat(price[1].replace(",", ".")) * 1e6;
  else if (priceK) out.price = parseFloat(priceK[1].replace(",", ".")) * 1e3;
  const kat = t.match(/(\d+)\s*\.?\s*kat/);
  if (kat) out.floor = kat[1];
  const yas = t.match(/(\d+)\s*yaş/);
  if (yas) out.buildingAge = +yas[1];
  if (/sıfır|sifir/.test(t)) out.buildingAge = 0;
  const aidat = t.match(/aidat\s*(\d[\d.]*)/);
  if (aidat) out.dues = +aidat[1].replace(/\./g, "");
  if (/kiralık|kiralik|kira\b/.test(t)) out.type = "kiralik";
  if (/satılık|satilik/.test(t)) out.type = "satilik";
  if (/krediye uygun/.test(t)) out.creditEligible = true;
  if (/krediye uygun değil|kredisiz/.test(t)) out.creditEligible = false;
  if (/eşyalı|esyali/.test(t)) out.furnished = true;
  const feats: string[] = [];
  if (/asansör/.test(t)) feats.push("Asansör");
  if (/otopark/.test(t)) feats.push("Otopark");
  if (/havuz/.test(t)) feats.push("Havuz");
  if (/site/.test(t)) feats.push("Site içi, 7/24 güvenlik");
  if (/doğalgaz|kombi/.test(t)) {
    feats.push("Doğalgaz kombi");
    out.heating = "Doğalgaz kombi";
  }
  if (/ebeveyn/.test(t)) feats.push("Ebeveyn banyosu");
  if (/ankastre/.test(t)) feats.push("Ankastre mutfak");
  if (/balkon/.test(t)) feats.push("Geniş balkon");
  if (feats.length) out.features = feats;
  if (/deniz/.test(t)) out.view = "Deniz manzaralı";
  for (const c of ["güney", "kuzey", "doğu", "batı"]) if (t.includes(c)) out.facade = cap(c);
  return out;
}

// ── 3) Saha Notu → Yapılandırılmış Geri Bildirim ─────────────
const POS = /beğen|bayıl|sevdi|sevmiş|ferah|aydınlık|memnun|olumlu|güzel|hoşuna|harika|manzara.*(iyi|güzel|sevdi)|ilgilen|ciddi/;
const NEG = /küçük|dar|pahalı|yüksek|karanlık|eski|gürültü|beğenmedi|uzak|nem|rutubet|bakımsız|kötü|sorun|olumsuz|vazgeç|istemedi|soğuk|yorgun/;

function normalizeClause(c: string) {
  let s = c.trim().replace(/^(ve|ama|fakat|ancak|lakin|yalnız|sadece)\s+/i, "");
  s = s.replace(/^müşteri\s+/i, "").replace(/^alıcı\s+/i, "");
  return cap(s.replace(/\s+/g, " "));
}

export function parseFieldNote(note: string, p: Property): Omit<FeedbackReport, "id" | "agentId" | "createdAt"> {
  const text = trLower(note);
  const clauses = note
    .split(/,|;|\.|\bama\b|\bfakat\b|\bancak\b|\blakin\b|\bve\b/i)
    .map((c) => c.trim())
    .filter((c) => c.length > 2);

  const positives: string[] = [];
  const objections: string[] = [];
  let genericPositive = 0;
  for (const c of clauses) {
    const lc = trLower(c);
    if (/teklif|veriyor|öneriyor|dedi/.test(lc) && /\d/.test(lc)) continue;
    if (NEG.test(lc)) objections.push(normalizeClause(c));
    else if (POS.test(lc)) {
      // "beğendi" gibi genel ifadeler duygu skoruna katılır, listeye somut olanlar yazılır
      if (/^(müşteri\s+|alıcı\s+)?(çok\s+)?(beğendi|beğendiler|sevdi|memnun kaldı|olumlu)$/.test(lc.trim())) genericPositive++;
      else positives.push(normalizeClause(c));
    }
  }

  // Teklif yakalama
  let offer: number | undefined;
  const m = text.match(/(\d+(?:[.,]\d+)?)\s*(milyon|mn|m|bin|k)?(?![a-zçğıöşü²\d])[^.]*?(teklif|veriyor|öneriyor|dedi|verir)/);
  const m2 = text.match(/(teklif|teklifi)[^\d]{0,20}(\d+(?:[.,]\d+)?)\s*(milyon|mn|m|bin|k)?/);
  const pick = m ? { n: m[1], u: m[2] } : m2 ? { n: m2[2], u: m2[3] } : null;
  if (pick) {
    let v = parseFloat(pick.n.replace(",", "."));
    if (pick.u === "bin" || pick.u === "k") v *= 1e3;
    else if (pick.u) v *= 1e6;
    else if (v < 1000) v *= p.type === "satilik" ? 1e6 : 1e3;
    offer = v;
  }
  const offerRatio = offer ? offer / p.price : undefined;

  // Duygu & ilgi skoru
  let interest = 45 + (positives.length + genericPositive) * 12 - objections.length * 10;
  if (/vazgeç|istemedi|beğenmedi|ilgilenmedi/.test(text)) interest -= 30;
  if (offerRatio) interest += offerRatio >= 0.95 ? 35 : offerRatio >= 0.9 ? 25 : 12;
  if (/tekrar|ikinci kez|eşiyle|ailesiyle|kapora/.test(text)) interest += 12;
  interest = Math.max(5, Math.min(98, interest));
  const sentiment: FeedbackReport["sentiment"] = interest >= 60 ? "olumlu" : interest >= 40 ? "notr" : "olumsuz";

  // Özet & sonraki adım
  const gap = offer ? p.price - offer : 0;
  let nextStep: string;
  if (offerRatio && offerRatio >= 0.95) {
    nextStep = `Teklif liste fiyatına çok yakın (${pct(offerRatio)}). Mülk sahibine bugün iletilmeli; ${tlShort(gap)} fark ile kapanış ihtimali yüksek.`;
  } else if (offerRatio && offerRatio >= 0.88) {
    const counter = Math.round((offer! + gap / 2) / 50_000) * 50_000;
    nextStep = `Teklifin liste fiyatına oranı ${pct(offerRatio)}. Mülk sahibine iletilip ${p.type === "satilik" ? tlShort(counter) : tl(counter)} civarında karşı teklif önerilebilir.`;
  } else if (offerRatio) {
    nextStep = `Teklif liste fiyatının belirgin altında (${pct(offerRatio)}). Mülk sahibine bilgi verilmeli; alıcıya emsal analizi paylaşılarak beklenti yönetilmeli.`;
  } else if (sentiment === "olumlu") {
    nextStep = "Alıcı sıcak. 48 saat içinde takip araması ve ikinci gösterim (eş/aile ile) planlanmalı.";
  } else if (sentiment === "notr") {
    nextStep = "İtirazlara yönelik alternatif portföy hazırlanıp 3 gün içinde dönüş yapılmalı.";
  } else {
    nextStep = "Bu daire için düşük ilgi. Müşteri profiline daha uygun portföyler önerilmeli.";
  }

  const summary = [
    sentiment === "olumlu" ? "Gösterim olumlu geçti." : sentiment === "notr" ? "Gösterim karışık geçti." : "Gösterim olumsuz geçti.",
    positives.length ? `Beğenilen: ${positives.map((x) => trLower(x)).join(", ")}.` : "",
    objections.length ? `Çekince: ${objections.map((x) => trLower(x)).join(", ")}.` : "",
    offer ? `Sözlü teklif: ${p.type === "satilik" ? tlShort(offer) : tl(offer)} (liste fiyatına oranı ${pct(offerRatio!)}).` : "",
  ]
    .filter(Boolean)
    .join(" ");

  return {
    propertyId: p.id,
    rawNote: note,
    sentiment,
    interest,
    positives,
    objections,
    offer,
    offerRatio,
    summary,
    nextStep,
  };
}

// ── 4) Mülk Sahibi Haftalık Raporu ───────────────────────────
export function buildOwnerReport(
  p: Property,
  agent: Agent,
  feedbacks: FeedbackReport[],
  appointments: Appointment[],
  now = new Date(),
) {
  const weekAgo = now.getTime() - 7 * 86400000;
  const fbs = feedbacks.filter((f) => f.propertyId === p.id).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  const weekFbs = fbs.filter((f) => +new Date(f.createdAt) >= weekAgo);
  const appts = appointments.filter((a) => a.propertyId === p.id && a.status !== "cancelled");
  const weekShowings = appts.filter((a) => a.status === "completed" && +new Date(a.start) >= weekAgo).length;
  const upcoming = appts.filter((a) => +new Date(a.start) > now.getTime() && a.status !== "completed").length;
  const offers = fbs.filter((f) => f.offer);
  const bestOffer = offers.sort((a, b) => (b.offer ?? 0) - (a.offer ?? 0))[0];
  const objectionCounts = new Map<string, number>();
  fbs.forEach((f) =>
    f.objections.forEach((o) => {
      const key = /fiyat|pahalı/i.test(o) ? "Fiyat" : /mutfak/i.test(o) ? "Mutfak" : /aidat/i.test(o) ? "Aidat" : /eski|bakım/i.test(o) ? "Bina yaşı / bakım" : /küçük|dar/i.test(o) ? "Metrekare / oda büyüklüğü" : o;
      objectionCounts.set(key, (objectionCounts.get(key) ?? 0) + 1);
    }),
  );
  const topObjections = Array.from(objectionCounts.entries()).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const diff = ppm2(p) / p.marketPricePerM2 - 1;
  const dom = daysBetween(p.listedAt, now);

  let assessment: string;
  if (bestOffer && (bestOffer.offerRatio ?? 0) >= 0.93)
    assessment = `Masada liste fiyatına oranı ${pct(bestOffer.offerRatio!)} olan bir teklif var. Kapanış için güçlü bir pozisyondayız; karşı teklif stratejisini birlikte belirleyelim.`;
  else if (diff > 0.05 && dom > 30)
    assessment = `Daire ${dom} gündür ilanda ve yoğun ilgi görüyor, ancak fiyat bölge emsallerinin yaklaşık %${Math.round(diff * 100)} üzerinde. Satış süresini kısaltmak için fiyat güncellemesini değerlendirmenizi öneririz.`;
  else if (topObjections[0]?.[0] === "Fiyat")
    assessment = "En sık çekince fiyat. Emsal analizini sizinle paylaşıp pazarlık marjını netleştirmek istiyoruz.";
  else assessment = "İlgi istikrarlı. Pazarlama çalışmalarımızı (Reels, portal öne çıkarma, QR branda) aynı tempoda sürdürüyoruz.";

  const text = [
    `Sayın ${p.ownerName},`,
    ``,
    `${p.neighborhood} ${p.rooms} dairenizin ${new Date(weekAgo).toLocaleDateString("tr-TR")} – ${now.toLocaleDateString("tr-TR")} haftalık performans raporu aşağıdadır.`,
    ``,
    `• Branda QR okutma (bu hafta): ${p.scansThisWeek} (toplam ${p.qrScans})`,
    `• Gerçekleşen yer gösterme: ${weekShowings}`,
    `• Planlanan randevu: ${upcoming}`,
    `• Alınan teklif: ${offers.length}${bestOffer ? ` (en yüksek ${tlShort(bestOffer.offer!)})` : ""}`,
    `• İlanda geçen süre: ${dom} gün`,
    ``,
    `Ziyaretçi geri bildirimleri:`,
    ...(weekFbs.length ? weekFbs : fbs.slice(0, 3)).map((f) => `– ${f.summary}`),
    topObjections.length ? `\nEn sık çekinceler: ${topObjections.map(([k, n]) => `${k} (${n})`).join(", ")}` : "",
    ``,
    `Değerlendirmemiz: ${assessment}`,
    ``,
    `Saygılarımızla,`,
    `${agent.name} — ${OFFICE.name}`,
    `${agent.phone}`,
  ].join("\n");

  return { text, weekShowings, upcoming, offers: offers.length, bestOffer, topObjections, assessment, dom };
}
