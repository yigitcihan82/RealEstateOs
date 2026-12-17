import type { Metadata, Viewport } from "next";
import "./globals.css";
import { StoreProvider } from "@/lib/store";

export const metadata: Metadata = {
  title: "Startkey City · AI Emlak Ofisi Yönetim Sistemi",
  description: "QR branda asistanı, çakışmasız randevu motoru, sekreterya kokpiti, saha paneli ve yönetim radarı.",
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0d1f3d" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body>
        <StoreProvider>{children}</StoreProvider>
      </body>
    </html>
  );
}
