"use client";
// Brandadaki QR kodun açtığı gerçek müşteri sayfası: /qr/{property_id}
import { useParams } from "next/navigation";
import { CustomerApp } from "@/components/customer/CustomerQR";
import { useStore } from "@/lib/store";

export default function QrPage() {
  const { id } = useParams<{ id: string }>();
  const { db, hydrated } = useStore();
  const property = db.properties.find((p) => p.id === id);

  if (!hydrated) return <div className="mx-auto mt-24 h-8 w-8 animate-spin rounded-full border-2 border-navy-900 border-t-transparent" />;
  if (!property)
    return (
      <div className="mx-auto mt-24 max-w-sm px-6 text-center text-slate-600">
        <div className="text-lg font-semibold text-navy-900">İlan bulunamadı</div>
        <p className="mt-1 text-sm">Bu daire satılmış ya da yayından kaldırılmış olabilir. Ofisimizi arayabilirsiniz.</p>
      </div>
    );
  return (
    <div className="mx-auto h-dvh max-w-md bg-white shadow-xl">
      <CustomerApp property={property} standalone />
    </div>
  );
}
