"""
Ev fotoğraflarından gimbal hissi veren tanıtım videosu üretir.
Tamamen yerel çalışır: fotoğraflar bilgisayardan dışarı çıkmaz.
(Derinlik modeli yalnızca ilk çalıştırmada indirilir.)
"""

# ══════════════════════════ AYARLAR ══════════════════════════
SURE_SN = 4              # Her fotoğrafın ekranda kalma süresi (sn)
FPS = 60                 # Saniyedeki kare sayısı
HAREKET_SIDDETI = 0.08   # Kamera hareketi. 0.05 sakin, 0.08 dengeli, 0.12 belirgin
GECIS_SURESI = 0.5       # Fotoğraflar arası yumuşak geçiş (sn)

MODEL = "Small"          # Derinlik modeli: "Small", "Base" veya "Large" (büyüdükçe yavaşlar)
VIDEO_BOYUTU = None      # None: ilk fotoğrafın boyutu. Reels için (1080, 1920), yatay için (1920, 1080)
AZAMI_KENAR = 3840       # VIDEO_BOYUTU None iken uzun kenar sınırı (3840 = 4K)
DERINLIK_BULANIKLIK = 0.008  # Derinlik yumuşatma (genişliğe oran). Kenarlar yırtılırsa artırın
KALITE_CRF = 17          # Video kalitesi: küçük sayı = daha iyi kalite, daha büyük dosya
# ═════════════════════════════════════════════════════════════

import os
import re
import sys
from pathlib import Path

os.environ.setdefault("HF_HUB_DISABLE_SYMLINKS_WARNING", "1")

import cv2
import imageio.v2 as imageio
import numpy as np
from PIL import Image, ImageOps
from tqdm import tqdm

KLASOR = Path(__file__).resolve().parent
GIRDI = KLASOR / "input_photos"
CIKTI = KLASOR / "output" / "ev_turu_gimbal.mp4"
UZANTILAR = {".jpg", ".jpeg", ".png", ".webp"}

# (ad, yana hareket, ileri hareket) — fotoğraflara sırayla dağıtılır
HAREKETLER = [
    ("İleri süzülme", 0.0, 1.0),
    ("Sağa kayma", 1.0, 0.0),
    ("İleri + sola çapraz", -0.6, 0.7),
    ("Sola kayma", -1.0, 0.0),
    ("İleri + sağa çapraz", 0.6, 0.7),
]

UZAK_ORAN = 0.5      # En uzak noktanın hareketi, en yakının bu kadarı (küçüldükçe derinlik de bükülme de artar)
HARITA_KENAR = 960   # Hareket haritasının hesaplandığı boyut (yumuşak olduğu için yeterli)


def fotograflari_bul():
    def dogal(p):  # 2.jpg, 10.jpg'den önce gelsin
        return [(0, int(s), "") if s.isdigit() else (1, 0, s) for s in re.split(r"(\d+)", p.name.lower()) if s]

    return sorted((p for p in GIRDI.iterdir() if p.suffix.lower() in UZANTILAR), key=dogal)


def fotograf_ac(yol):
    """PIL ile açar: Türkçe karakterli dosya adları ve telefonun döndürme bilgisi desteklenir."""
    with Image.open(yol) as im:
        return np.asarray(ImageOps.exif_transpose(im).convert("RGB"))


def video_boyutu(foto):
    if VIDEO_BOYUTU:
        w, h = VIDEO_BOYUTU
    else:
        h, w = foto.shape[:2]
        k = min(1.0, AZAMI_KENAR / max(w, h))
        w, h = w * k, h * k
    return int(w) // 2 * 2, int(h) // 2 * 2  # H.264 çift sayı ister


def kirp_ve_boyutla(foto, W, H):
    """Boşluk bırakmadan, ortadan kırparak video boyutuna getirir."""
    h, w = foto.shape[:2]
    k = max(W / w, H / h)
    kw, kh = min(w, round(W / k)), min(h, round(H / k))
    x, y = (w - kw) // 2, (h - kh) // 2
    yontem = cv2.INTER_AREA if k < 1 else cv2.INTER_CUBIC
    return cv2.resize(foto[y:y + kh, x:x + kw], (W, H), interpolation=yontem)


class DerinlikModeli:
    def __init__(self):
        import torch
        from transformers import AutoImageProcessor, AutoModelForDepthEstimation

        self.torch = torch
        if torch.cuda.is_available():
            self.cihaz, ad = "cuda", torch.cuda.get_device_name(0)
        elif torch.backends.mps.is_available():
            self.cihaz, ad = "mps", "Apple GPU"
        else:
            self.cihaz, ad = "cpu", "işlemci"
        kimlik = f"depth-anything/Depth-Anything-V2-{MODEL}-hf"
        print(f"Derinlik modeli: {kimlik}\nCihaz: {self.cihaz} ({ad})")
        self.islemci = AutoImageProcessor.from_pretrained(kimlik)
        self.model = AutoModelForDepthEstimation.from_pretrained(kimlik).to(self.cihaz).eval()

    def tahmin(self, foto, w, h):
        """0 = en uzak, 1 = en yakın; w×h boyutunda yumuşatılmış derinlik."""
        girdi = self.islemci(images=Image.fromarray(foto), return_tensors="pt").to(self.cihaz)
        with self.torch.inference_mode():
            d = self.model(**girdi).predicted_depth[0].float().cpu().numpy()
        d = cv2.resize(d, (w, h), interpolation=cv2.INTER_LINEAR)
        alt, ust = np.percentile(d, (1, 99))
        d = np.clip((d - alt) / max(ust - alt, 1e-6), 0, 1).astype(np.float32)
        # Ön plan biraz genişletilir: esneme eşyanın kenarında değil arka planda kalır
        sigma = max(1.0, DERINLIK_BULANIKLIK * w)
        cap = 2 * round(sigma) + 1
        d = cv2.dilate(d, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (cap, cap)))
        return cv2.GaussianBlur(d, (0, 0), sigma)


class Klip:
    def __init__(self, foto, derinlik, hareket, kare_sayisi):
        self.foto, self.n = foto, kare_sayisi
        self.H, self.W = foto.shape[:2]
        _, yan, ileri = hareket
        # Koordinatlar -1..1. Yakındaki nesne klip boyunca genişliğin
        # HAREKET_SIDDETI kadarı yol alır; uzaktakiler daha az.
        self.yan = yan * HAREKET_SIDDETI
        self.ileri = ileri * HAREKET_SIDDETI * 2
        self.hiz = UZAK_ORAN + (1 - UZAK_ORAN) * derinlik
        # Güvenli kırpma: yana kaymada bile fotoğrafın dışına çıkılmaz
        self.kirpma = 1 - abs(self.yan)
        h, w = derinlik.shape
        self.x, self.y = np.meshgrid(
            ((np.arange(w, dtype=np.float32) + 0.5) / w * 2 - 1) * self.kirpma,
            ((np.arange(h, dtype=np.float32) + 0.5) / h * 2 - 1) * self.kirpma,
        )

    def kare(self, i):
        p = i / max(1, self.n - 1)
        e = float(1 - np.cos(np.pi * p)) / 2  # sinüs ease-in-out (float: diziler float32 kalsın)
        tx, s = self.yan * (2 * e - 1), self.ileri * e
        h, w = self.hiz.shape
        # Her çıkış pikselinin fotoğrafta nereden geldiğini bul. Derinlik de o
        # noktadan okunması gerektiği için birkaç adımda yaklaşılır.
        hiz = self.hiz
        for _ in range(5):
            sx = self.x * (1 - s * hiz) + tx * hiz
            sy = self.y * (1 - s * hiz)
            okunan = cv2.remap(self.hiz, (sx + 1) * w / 2 - 0.5, (sy + 1) * h / 2 - 0.5,
                               cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)
            hiz = (hiz + okunan) / 2
        sx = self.x * (1 - s * hiz) + tx * hiz
        sy = self.y * (1 - s * hiz)
        mx = cv2.resize((sx + 1) * self.W / 2 - 0.5, (self.W, self.H), interpolation=cv2.INTER_LINEAR)
        my = cv2.resize((sy + 1) * self.H / 2 - 0.5, (self.W, self.H), interpolation=cv2.INTER_LINEAR)
        return cv2.remap(self.foto, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT_101)


def main():
    GIRDI.mkdir(exist_ok=True)
    CIKTI.parent.mkdir(exist_ok=True)
    yollar = fotograflari_bul()
    if not yollar:
        sys.exit(f"Fotoğraf bulunamadı. Fotoğrafları şu klasöre koyun: {GIRDI}")

    n = max(2, round(SURE_SN * FPS))
    gecis = round(GECIS_SURESI * FPS) if len(yollar) > 1 else 0
    if gecis * 2 > n:
        sys.exit("GECIS_SURESI, SURE_SN'nin yarısından uzun olamaz.")

    W, H = video_boyutu(fotograf_ac(yollar[0]))
    k = min(1.0, HARITA_KENAR / max(W, H))
    hw, hh = round(W * k), round(H * k)
    toplam = len(yollar) * n - (len(yollar) - 1) * gecis
    print(f"{len(yollar)} fotoğraf | {W}x{H} | {FPS} FPS | {toplam / FPS:.1f} sn")
    model = DerinlikModeli()

    # Yarıda kesilirse önceki video bozulmasın diye geçici dosyaya yazılır
    gecici = CIKTI.with_name("_hazirlaniyor.mp4")
    yazici = imageio.get_writer(
        gecici, fps=FPS, codec="libx264", quality=None, pixelformat="yuv420p", macro_block_size=2,
        output_params=["-crf", str(KALITE_CRF), "-preset", "fast", "-movflags", "+faststart"],
    )
    tamam = False
    try:
        onceki = None
        with tqdm(total=toplam, unit="kare", desc="Video") as cubuk:
            for sira, yol in enumerate(yollar):
                hareket = HAREKETLER[sira % len(HAREKETLER)]
                ham = fotograf_ac(yol)
                oran = (ham.shape[1] / ham.shape[0]) / (W / H)
                if not 0.75 < oran < 1.34:
                    tqdm.write(f"  Uyarı: {yol.name} video oranına uymuyor, kenarlarından kırpılacak.")
                foto = kirp_ve_boyutla(ham, W, H)
                tqdm.write(f"[{sira + 1}/{len(yollar)}] {yol.name}: {hareket[0]}")
                klip = Klip(foto, model.tahmin(foto, hw, hh), hareket, n)
                son = n - gecis if sira < len(yollar) - 1 else n
                for i in range(son):
                    kare = klip.kare(i)
                    if onceki is not None and i < gecis:
                        a = (i + 1) / (gecis + 1)
                        kare = cv2.addWeighted(onceki.kare(n - gecis + i), 1 - a, kare, a, 0)
                    yazici.append_data(kare)
                    cubuk.update()
                onceki = klip
        tamam = True
    finally:
        yazici.close()
        if not tamam:
            gecici.unlink(missing_ok=True)
    gecici.replace(CIKTI)
    print(f"\nHazır: {CIKTI} ({CIKTI.stat().st_size / 1e6:.1f} MB)")


if __name__ == "__main__":
    for akis in (sys.stdout, sys.stderr):  # Windows terminalinde Türkçe karakterler
        akis.reconfigure(encoding="utf-8")
    try:
        main()
    except KeyboardInterrupt:
        sys.exit("\nDurduruldu.")
