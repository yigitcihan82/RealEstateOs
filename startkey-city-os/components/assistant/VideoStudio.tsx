"use client";
// ─────────────────────────────────────────────────────────────
// VİDEO STÜDYOSU — Ev fotoğraflarından gezinti videosu
//  • Her fotoğrafa yavaş yakınlaşma + kaydırma (Ken Burns) ve yumuşak geçiş
//  • Açılışta "kanca" metni, altta oda etiketi, kapanışta fiyat + QR kartı
//  • Reels (9:16) ya da YouTube/portal (16:9) formatı
//  • Tamamen tarayıcıda üretilir: fotoğraflar bilgisayardan dışarı çıkmaz
// ─────────────────────────────────────────────────────────────
import { ArrowLeft, ArrowRight, Download, Film, ImagePlus, Music, Play, Square, Trash2, Video } from "lucide-react";
import { QRCodeCanvas } from "qrcode.react";
import { useEffect, useMemo, useRef, useState } from "react";
import { generateReels } from "@/lib/ai";
import { OFFICE } from "@/lib/config";
import { priceLabel, tlShort } from "@/lib/format";
import { useStore } from "@/lib/store";
import type { Property } from "@/lib/types";
import { Badge, Button, Card, CardHeader, Empty, Field, cx, inputCls } from "../shared/ui";

type Slide = { id: string; img: HTMLImageElement; url: string; label: string };
type Format = "9:16" | "16:9";

const LABELS = ["Salon", "Mutfak", "Yatak odası", "Ebeveyn banyosu", "Banyo", "Çocuk odası", "Balkon", "Manzara", "Giriş / hol", "Dış cephe", "Site / havuz", "—"];
const NAVY = "#0d1f3d";
const GOLD = "#ecc05a";
const FADE = 0.8; // fotoğraflar arası geçiş (sn)
const INTRO = 3; // kanca metninin ekranda kalma süresi (sn)
const OUTRO = 4; // kapanış kartı (sn)

const SIZE: Record<Format, [number, number]> = { "9:16": [1080, 1920], "16:9": [1920, 1080] };

interface Cfg {
  W: number;
  H: number;
  slides: Slide[];
  per: number;
  hook: string;
  property: Property;
  qr: HTMLCanvasElement | null;
  showText: boolean;
}

const totalDuration = (c: Pick<Cfg, "slides" | "per">) => c.slides.length * c.per + OUTRO;

// ── çizim yardımcıları ───────────────────────────────────────
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  const words = text.replace(/ (₺|TL|m²)/g, "\u00a0$1").split(/ +/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

const ease = (x: number) => x * x * (3 - 2 * x);

/** Fotoğrafı "cover" mantığıyla, yakınlaşma ve kaydırmayla çizer */
function drawKenBurns(ctx: CanvasRenderingContext2D, W: number, H: number, img: HTMLImageElement, index: number, p: number) {
  const zoomIn = index % 2 === 0;
  const s = zoomIn ? 1.0 + 0.14 * p : 1.14 - 0.14 * p;
  const dirs = [
    [1, 0],
    [-1, 0.4],
    [0.3, 1],
    [-0.6, -0.6],
    [0, -1],
  ];
  const [dx, dy] = dirs[index % dirs.length];
  const base = Math.max(W / img.naturalWidth, H / img.naturalHeight) * s;
  const dw = img.naturalWidth * base;
  const dh = img.naturalHeight * base;
  const k = p - 0.5;
  const x = (W - dw) / 2 + dx * k * (dw - W) * 0.9;
  const y = (H - dh) / 2 + dy * k * (dh - H) * 0.9;
  ctx.drawImage(img, x, y, dw, dh);
}

function drawFrame(ctx: CanvasRenderingContext2D, t: number, c: Cfg) {
  const { W, H, slides, per, property: p } = c;
  const u = Math.min(W, H) / 1080; // ölçek birimi
  const n = slides.length;
  const showEnd = n * per;

  ctx.fillStyle = NAVY;
  ctx.fillRect(0, 0, W, H);
  if (n === 0) return;

  // 1) Fotoğraflar
  const idx = Math.min(n - 1, Math.floor(t / per));
  const local = t - idx * per;
  const prog = (i: number, tt: number) => Math.min(1, Math.max(0, tt / (per + FADE)));
  ctx.globalAlpha = 1;
  drawKenBurns(ctx, W, H, slides[idx].img, idx, prog(idx, local + (idx > 0 ? FADE : 0))); // geçişte başlayan hareket sürsün
  if (local > per - FADE && idx + 1 < n) {
    ctx.globalAlpha = ease((local - (per - FADE)) / FADE);
    drawKenBurns(ctx, W, H, slides[idx + 1].img, idx + 1, prog(idx + 1, local - (per - FADE)));
    ctx.globalAlpha = 1;
  }

  if (c.showText && t < showEnd) {
    // Üst bant: logo + tür
    const g1 = ctx.createLinearGradient(0, 0, 0, 260 * u);
    g1.addColorStop(0, "rgba(7,20,42,0.65)");
    g1.addColorStop(1, "rgba(7,20,42,0)");
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, 260 * u);
    ctx.font = `700 ${30 * u}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = GOLD;
    ctx.textBaseline = "top";
    ctx.textAlign = "left";
    ctx.fillText(OFFICE.name.toUpperCase(), 56 * u, 64 * u);
    const tag = p.type === "satilik" ? "SATILIK" : "KİRALIK";
    ctx.font = `800 ${28 * u}px Inter, system-ui, sans-serif`;
    const tw = ctx.measureText(tag).width + 40 * u;
    roundRect(ctx, W - tw - 56 * u, 54 * u, tw, 52 * u, 26 * u);
    ctx.fillStyle = GOLD;
    ctx.fill();
    ctx.fillStyle = NAVY;
    ctx.textAlign = "center";
    ctx.fillText(tag, W - tw / 2 - 56 * u, 66 * u);

    // Alt bant: oda etiketi + daire bilgisi
    const label = slides[local > per - FADE / 2 && idx + 1 < n ? idx + 1 : idx].label;
    const g2 = ctx.createLinearGradient(0, H - 420 * u, 0, H);
    g2.addColorStop(0, "rgba(7,20,42,0)");
    g2.addColorStop(1, "rgba(7,20,42,0.85)");
    ctx.fillStyle = g2;
    ctx.fillRect(0, H - 420 * u, W, 420 * u);
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    if (label && label !== "—") {
      ctx.font = `800 ${78 * u}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = "#fff";
      ctx.fillText(label, 56 * u, H - 170 * u);
    }
    ctx.font = `500 ${34 * u}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = "rgba(255,255,255,0.85)";
    ctx.fillText(`${p.neighborhood}, ${p.district} · ${p.rooms} · ${p.grossM2} m²`, 56 * u, H - 110 * u);

    // İlerleme çubuğu
    ctx.fillStyle = "rgba(255,255,255,0.25)";
    ctx.fillRect(56 * u, H - 66 * u, W - 112 * u, 6 * u);
    ctx.fillStyle = GOLD;
    ctx.fillRect(56 * u, H - 66 * u, (W - 112 * u) * Math.min(1, t / showEnd), 6 * u);
  }

  // 2) Açılış kancası
  if (c.showText && c.hook && t < INTRO) {
    const a = t < 0.4 ? t / 0.4 : t > INTRO - 0.5 ? (INTRO - t) / 0.5 : 1;
    ctx.globalAlpha = Math.max(0, a);
    ctx.font = `800 ${86 * u}px Inter, system-ui, sans-serif`;
    const lines = wrap(ctx, c.hook, W - 160 * u);
    const lh = 104 * u;
    const boxH = lines.length * lh + 80 * u;
    const y0 = H * 0.42 - boxH / 2;
    roundRect(ctx, 60 * u, y0, W - 120 * u, boxH, 36 * u);
    ctx.fillStyle = "rgba(13,31,61,0.82)";
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    lines.forEach((l, i) => ctx.fillText(l, W / 2, y0 + 40 * u + i * lh));
    ctx.globalAlpha = 1;
  }

  // 3) Kapanış kartı
  if (t >= showEnd - 0.6) {
    const a = Math.min(1, (t - (showEnd - 0.6)) / 0.6);
    ctx.globalAlpha = a;
    ctx.fillStyle = NAVY;
    ctx.fillRect(0, 0, W, H);
    const vertical = H > W;
    const cx0 = vertical ? W / 2 : W * 0.34;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    let y = vertical ? 260 * u : 180 * u;
    ctx.font = `700 ${34 * u}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = GOLD;
    ctx.fillText(OFFICE.name.toUpperCase(), cx0, y);
    y += 80 * u;
    ctx.font = `900 ${120 * u}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = "#fff";
    ctx.fillText(p.type === "satilik" ? "SATILIK" : "KİRALIK", cx0, y);
    y += 150 * u;
    ctx.font = `600 ${50 * u}px Inter, system-ui, sans-serif`;
    ctx.fillText(`${p.neighborhood} · ${p.rooms} · ${p.grossM2} m²`, cx0, y);
    y += 90 * u;
    ctx.font = `800 ${96 * u}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = GOLD;
    ctx.fillText(p.type === "satilik" ? tlShort(p.price) : `${tlShort(p.price)} / ay`, cx0, y);
    y += 140 * u;
    if (p.type === "satilik" && p.creditEligible) {
      ctx.font = `600 ${38 * u}px Inter, system-ui, sans-serif`;
      ctx.fillStyle = "rgba(255,255,255,0.8)";
      ctx.fillText("Krediye uygun", cx0, y);
      y += 80 * u;
    }
    const qs = 330 * u;
    const qx = vertical ? W / 2 - qs / 2 : W * 0.72 - qs / 2;
    const qy = vertical ? y + 20 * u : H / 2 - qs / 2 - 60 * u;
    roundRect(ctx, qx - 24 * u, qy - 24 * u, qs + 48 * u, qs + 48 * u, 28 * u);
    ctx.fillStyle = "#fff";
    ctx.fill();
    if (c.qr) ctx.drawImage(c.qr, qx, qy, qs, qs);
    ctx.font = `700 ${38 * u}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = "#fff";
    ctx.fillText("QR'ı okut, hemen randevu al", vertical ? W / 2 : W * 0.72, qy + qs + 60 * u);
    ctx.font = `800 ${56 * u}px Inter, system-ui, sans-serif`;
    ctx.fillStyle = GOLD;
    ctx.fillText(OFFICE.phone, vertical ? W / 2 : cx0, vertical ? qy + qs + 140 * u : y + 20 * u);
    ctx.globalAlpha = 1;
  }
}

function pickMime() {
  const opts = ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"];
  return opts.find((m) => typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) ?? "video/webm";
}

const safeName = (s: string) =>
  s
    .replace(/[çÇ]/g, "c").replace(/[ğĞ]/g, "g").replace(/[ıİ]/g, "i").replace(/[öÖ]/g, "o").replace(/[şŞ]/g, "s").replace(/[üÜ]/g, "u")
    .replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "");

export function VideoStudio() {
  const { db, pushToast } = useStore();
  const [pid, setPid] = useState(db.properties[0].id);
  const property = db.properties.find((p) => p.id === pid) ?? db.properties[0];
  const hooks = useMemo(
    () =>
      generateReels({
        ...property,
        furnished: property.furnished,
      }).hooks,
    [property],
  );
  const [slides, setSlides] = useState<Slide[]>([]);
  const [format, setFormat] = useState<Format>("9:16");
  const [per, setPer] = useState(3);
  const [hook, setHook] = useState(hooks[0]);
  const [showText, setShowText] = useState(true);
  const [music, setMusic] = useState<File | null>(null);
  const [mode, setMode] = useState<"idle" | "preview" | "recording">("idle");
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ url: string; ext: string; size: number } | null>(null);
  const [origin, setOrigin] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const qrRef = useRef<HTMLCanvasElement>(null);
  const rafRef = useRef<number>(0);
  const stopRef = useRef<() => void>(() => {});

  useEffect(() => setOrigin(window.location.origin), []);
  useEffect(() => setHook(hooks[0]), [hooks]);

  const [W, H] = SIZE[format];
  const cfg = (): Cfg => ({ W, H, slides, per, hook, property, qr: qrRef.current, showText });
  const total = totalDuration({ slides, per });

  // Statik önizleme karesi
  useEffect(() => {
    if (mode !== "idle") return;
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    drawFrame(ctx, slides.length ? Math.min(1.2, total) : 0, cfg());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slides, format, per, hook, property, showText, mode, origin]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const addFiles = async (files: FileList | null) => {
    if (!files) return;
    const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
    const loaded = await Promise.all(
      list.map(
        (f, i) =>
          new Promise<Slide | null>((resolve) => {
            const url = URL.createObjectURL(f);
            const img = new Image();
            img.onload = () => resolve({ id: `${Date.now()}-${i}-${f.name}`, img, url, label: LABELS[(slides.length + i) % (LABELS.length - 1)] });
            img.onerror = () => resolve(null);
            img.src = url;
          }),
      ),
    );
    setSlides((s) => [...s, ...(loaded.filter(Boolean) as Slide[])]);
    setResult(null);
  };

  const move = (i: number, d: number) =>
    setSlides((s) => {
      const j = i + d;
      if (j < 0 || j >= s.length) return s;
      const c = [...s];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });

  /** Zamanı ilerleterek oynatır; kayıt sırasında da aynı döngü kullanılır */
  const play = (onDone?: () => void) => {
    const ctx = canvasRef.current!.getContext("2d")!;
    const c = cfg();
    const t0 = performance.now();
    const loop = () => {
      const t = (performance.now() - t0) / 1000;
      drawFrame(ctx, Math.min(t, total), c);
      setProgress(Math.min(1, t / total));
      if (t < total) rafRef.current = requestAnimationFrame(loop);
      else onDone?.();
    };
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(loop);
  };

  const preview = () => {
    setMode("preview");
    stopRef.current = () => {
      cancelAnimationFrame(rafRef.current);
      setMode("idle");
    };
    play(() => setMode("idle"));
  };

  const record = async () => {
    const canvas = canvasRef.current!;
    setResult(null);
    setMode("recording");
    const stream = canvas.captureStream(30);
    let audio: HTMLAudioElement | null = null;
    let actx: AudioContext | null = null;
    if (music) {
      audio = new Audio(URL.createObjectURL(music));
      actx = new AudioContext();
      const src = actx.createMediaElementSource(audio);
      const dest = actx.createMediaStreamDestination();
      const gain = actx.createGain();
      gain.gain.value = 0.8;
      src.connect(gain).connect(dest);
      dest.stream.getAudioTracks().forEach((tr) => stream.addTrack(tr));
      // Son 1.5 sn'de sesi kıs
      gain.gain.setValueAtTime(0.8, actx.currentTime + Math.max(0, total - 1.5));
      gain.gain.linearRampToValueAtTime(0, actx.currentTime + total);
    }
    const mime = pickMime();
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 10_000_000 });
    const chunks: Blob[] = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: mime.split(";")[0] });
      setResult({ url: URL.createObjectURL(blob), ext: mime.includes("mp4") ? "mp4" : "webm", size: blob.size });
      setMode("idle");
      audio?.pause();
      actx?.close();
      pushToast({ title: "Video hazır", body: "İndirip Instagram, Sahibinden veya WhatsApp'ta paylaşabilirsiniz.", tone: "success" });
    };
    stopRef.current = () => {
      cancelAnimationFrame(rafRef.current);
      if (rec.state !== "inactive") rec.stop();
    };
    rec.start(250);
    if (audio) await audio.play().catch(() => {});
    play(() => setTimeout(() => rec.state !== "inactive" && rec.stop(), 150));
  };

  const busy = mode !== "idle";

  return (
    <div className="grid gap-5 xl:grid-cols-[1fr_460px]">
      <div className="space-y-5">
        <Card>
          <CardHeader icon={<ImagePlus size={16} />} title="1. Fotoğrafları ekle" subtitle="Gezinti sırasına dizin: giriş → salon → mutfak → odalar → balkon/manzara" right={<Badge tone="slate">{slides.length} fotoğraf</Badge>} />
          <div className="space-y-4 p-5">
            <Field label="Daire">
              <select className={inputCls} value={pid} onChange={(e) => setPid(e.target.value)} disabled={busy}>
                {db.properties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.neighborhood} {p.rooms} — {priceLabel(p.price, p.type)}
                  </option>
                ))}
              </select>
            </Field>
            <label
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                addFiles(e.dataTransfer.files);
              }}
              className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center hover:border-navy-700 hover:bg-navy-50"
            >
              <ImagePlus className="text-navy-700" />
              <span className="text-sm font-medium text-slate-800">Fotoğrafları buraya sürükleyin ya da tıklayıp seçin</span>
              <span className="text-xs text-slate-500">JPG/PNG · 6–12 fotoğraf ideal · fotoğraflar bilgisayarınızdan dışarı gönderilmez</span>
              <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => addFiles(e.target.files)} disabled={busy} />
            </label>
            {slides.length === 0 ? (
              <Empty>Henüz fotoğraf yok.</Empty>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                {slides.map((s, i) => (
                  <div key={s.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <div className="relative aspect-[4/3] bg-slate-100">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={s.url} alt={s.label} className="h-full w-full object-cover" />
                      <span className="absolute left-1.5 top-1.5 rounded-md bg-navy-900/80 px-1.5 text-[11px] font-semibold text-white">{i + 1}</span>
                    </div>
                    <div className="space-y-1.5 p-2">
                      <select
                        className="w-full rounded-lg border border-slate-200 px-1.5 py-1 text-xs"
                        value={s.label}
                        onChange={(e) => setSlides((x) => x.map((y) => (y.id === s.id ? { ...y, label: e.target.value } : y)))}
                      >
                        {LABELS.map((l) => (
                          <option key={l} value={l}>
                            {l === "—" ? "Etiket yok" : l}
                          </option>
                        ))}
                      </select>
                      <div className="flex justify-between">
                        <button className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Öne al">
                          <ArrowLeft size={14} />
                        </button>
                        <button className="rounded p-1 text-rose-500 hover:bg-rose-50" onClick={() => setSlides((x) => x.filter((y) => y.id !== s.id))} aria-label="Sil">
                          <Trash2 size={14} />
                        </button>
                        <button className="rounded p-1 text-slate-500 hover:bg-slate-100 disabled:opacity-30" disabled={i === slides.length - 1} onClick={() => move(i, 1)} aria-label="Arkaya al">
                          <ArrowRight size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>

        <Card>
          <CardHeader icon={<Film size={16} />} title="2. Video ayarları" />
          <div className="grid gap-4 p-5 sm:grid-cols-2">
            <Field label="Format">
              <div className="flex gap-1.5">
                {(["9:16", "16:9"] as Format[]).map((f) => (
                  <button
                    key={f}
                    disabled={busy}
                    onClick={() => setFormat(f)}
                    className={cx("flex-1 rounded-xl px-3 py-2 text-sm ring-1 ring-inset", format === f ? "bg-navy-900 text-white ring-navy-900" : "bg-white text-slate-700 ring-slate-200")}
                  >
                    {f === "9:16" ? "Dikey 9:16 · Reels/Story" : "Yatay 16:9 · YouTube/portal"}
                  </button>
                ))}
              </div>
            </Field>
            <Field label={`Fotoğraf başına süre: ${per} sn (toplam ≈ ${Math.round(total)} sn)`}>
              <input type="range" min={2} max={5} step={0.5} value={per} disabled={busy} onChange={(e) => setPer(+e.target.value)} className="w-full accent-navy-900" />
            </Field>
            <Field label="Açılış kancası (ilk 3 sn)" className="sm:col-span-2">
              <input className={inputCls} value={hook} onChange={(e) => setHook(e.target.value)} disabled={busy} />
              <div className="mt-1.5 flex flex-wrap gap-1">
                {hooks.map((h) => (
                  <button key={h} onClick={() => setHook(h)} className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-200">
                    {h}
                  </button>
                ))}
              </div>
            </Field>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={showText} onChange={(e) => setShowText(e.target.checked)} disabled={busy} /> Yazıları göster (logo, oda adı, kanca)
            </label>
            <Field label="Arka plan müziği (isteğe bağlı, telifsiz MP3)">
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50">
                <Music size={15} /> {music ? music.name : "Müzik dosyası seç"}
                <input type="file" accept="audio/*" className="hidden" onChange={(e) => setMusic(e.target.files?.[0] ?? null)} disabled={busy} />
              </label>
            </Field>
          </div>
        </Card>
      </div>

      {/* Önizleme ve dışa aktarma */}
      <Card className="h-fit xl:sticky xl:top-20">
        <CardHeader icon={<Video size={16} />} title="3. Önizle ve videoyu oluştur" subtitle={`${W}×${H} · 30 fps`} />
        <div className="space-y-4 p-5">
          <div className="flex justify-center rounded-2xl bg-slate-900 p-3">
            <canvas ref={canvasRef} width={W} height={H} className={cx("rounded-lg bg-navy-900", format === "9:16" ? "h-[520px] w-auto" : "h-auto w-full")} />
          </div>
          {busy && (
            <div>
              <div className="mb-1 flex justify-between text-xs text-slate-500">
                <span>{mode === "recording" ? "Kaydediliyor… bu sekmede kalın" : "Önizleme oynatılıyor"}</span>
                <span>%{Math.round(progress * 100)}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full bg-gold-400 transition-all" style={{ width: `${progress * 100}%` }} />
              </div>
            </div>
          )}
          <div className="flex gap-2">
            {busy ? (
              <Button variant="danger" className="flex-1" onClick={() => stopRef.current()}>
                <Square size={14} /> Durdur
              </Button>
            ) : (
              <>
                <Button variant="secondary" className="flex-1" disabled={!slides.length} onClick={preview}>
                  <Play size={15} /> Önizle
                </Button>
                <Button variant="accent" className="flex-1" disabled={!slides.length} onClick={record}>
                  <Film size={15} /> Videoyu oluştur
                </Button>
              </>
            )}
          </div>
          {result && (
            <div className="animate-pop space-y-2 rounded-xl bg-emerald-50 p-3 ring-1 ring-emerald-200">
              <video src={result.url} controls className="max-h-64 w-full rounded-lg bg-black" />
              <a
                href={result.url}
                download={`${safeName(`${property.neighborhood}-${property.rooms}`)}-${format === "9:16" ? "reels" : "yatay"}.${result.ext}`}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
              >
                <Download size={15} /> Videoyu indir ({result.ext.toUpperCase()}, {(result.size / 1e6).toFixed(1)} MB)
              </a>
              {result.ext === "webm" && (
                <p className="text-[11px] text-emerald-900">
                  Tarayıcınız WEBM üretti. Instagram için MP4 gerekirse güncel Chrome kullanın ya da bir dönüştürücüyle MP4&apos;e çevirin.
                </p>
              )}
            </div>
          )}
          <p className="text-[11px] leading-relaxed text-slate-500">
            Her fotoğrafa yavaş yakınlaşma/kaydırma ve yumuşak geçiş eklenir; sonda fiyat ve dairenin QR kodu çıkar. Video tamamen tarayıcınızda üretilir. Kayıt gerçek zamanlıdır: video ne kadar sürüyorsa üretim de o kadar sürer.
          </p>
        </div>
      </Card>

      {/* Kapanış kartına çizilen QR (gizli) */}
      <div className="hidden">
        <QRCodeCanvas ref={qrRef} value={`${origin}/qr/${property.id}`} size={400} fgColor={NAVY} />
      </div>
    </div>
  );
}
