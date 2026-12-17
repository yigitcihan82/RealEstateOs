# Ev Turu Gimbal

> 🚧 Geliştirme aşamasında.

Ev fotoğraflarından, gimbal ile çekilmiş hissi veren bir tanıtım videosu üretir.

## Nasıl çalışır?

1. Depth Anything V2 modeli her fotoğrafın derinlik haritasını çıkarır.
2. Yakın nesneler uzaktakilerden daha fazla hareket ettirilir; böylece fotoğrafta derinlik hissi oluşur.
3. Fotoğraflar yumuşak geçişlerle birleştirilip MP4 olarak kaydedilir.

İşlem bilgisayarda yapılır, fotoğraflar dışarı gönderilmez. Derinlik modeli ilk çalıştırmada indirilir.

## Kurulum

Python 3.13 ile geliştirildi. NVIDIA ekran kartı varsa onu kullanır, yoksa işlemciyle (daha yavaş) çalışır.

Windows (PowerShell):

```powershell
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt
```

## Kullanım

1. Bu klasörde `input_photos` adlı bir klasör oluşturup fotoğrafları içine koyun (`.jpg`, `.jpeg`, `.png`, `.webp`). Videoda dosya adı sırası kullanılır.
2. Çalıştırın:

```powershell
.\venv\Scripts\python.exe gimbal_video.py
```

Video `output/ev_turu_gimbal.mp4` olarak kaydedilir.

## Ayarlar

`gimbal_video.py` dosyasının başından değiştirilir:

| Ayar | Anlamı | Varsayılan |
| --- | --- | --- |
| `SURE_SN` | Her fotoğrafın süresi (sn) | `4` |
| `FPS` | Saniyedeki kare sayısı | `60` |
| `HAREKET_SIDDETI` | Kamera hareketinin gücü | `0.08` |
| `GECIS_SURESI` | Fotoğraflar arası geçiş (sn) | `0.5` |
| `MODEL` | Derinlik modeli: `Small`, `Base`, `Large` | `Small` |
| `VIDEO_BOYUTU` | Reels için `(1080, 1920)`; `None` ise ilk fotoğrafın boyutu | `None` |

Depoda örnek fotoğraf bulunmaz; kendi fotoğraflarınızı kullanın.
