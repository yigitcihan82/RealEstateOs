// İsteğe bağlı Claude entegrasyonu. ANTHROPIC_API_KEY yoksa 501 döner ve
// arayüz otomatik olarak yerel kural motoruna (lib/ai.ts) düşer.
export const runtime = "nodejs";

const MODEL = process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5";

export async function GET() {
  return Response.json({ enabled: !!process.env.ANTHROPIC_API_KEY, model: MODEL });
}

type Msg = { role: "user" | "assistant"; content: string };

function buildPrompt(task: string, payload: any): { system: string; messages: Msg[] } | null {
  const prop = JSON.stringify(payload?.property ?? {}, null, 1);
  if (task === "chat") {
    const history: Msg[] = (payload.history ?? [])
      .slice(-8)
      .map((m: any) => ({ role: m.from === "user" ? "user" : "assistant", content: String(m.text) }));
    // Mesaj dizisi "user" ile başlamalı
    while (history.length && history[0].role !== "user") history.shift();
    return {
      system: `Sen Startkey City emlak ofisinin QR branda asistanısın. Müşteri şu anda dairenin önünde, telefonundan yazıyor.
Kurallar:
- Yalnızca aşağıdaki daire verisine dayan; veride olmayan bilgiyi uydurma, "danışmanımız yerinde netleştirir" de.
- Doğal, sıcak ve ikna edici bir Türkçe kullan; en fazla 3-4 cümle.
- Pazarlık / son fiyat sorularında rakam verme, danışmana yönlendir.
- Randevu saatlerini sen önerme; randevu isteğinde "Aşağıdan uygun günü seçebilirsiniz" de (sistem takvimi kendisi gösterir).
- Sorumlu danışman: ${payload?.agent?.name ?? "danışmanımız"}.
Daire verisi (JSON):
${prop}`,
      messages: [...history, { role: "user", content: String(payload.question ?? "") }],
    };
  }
  if (task === "listing") {
    return {
      system:
        "Sen İzmir'de çalışan, Sahibinden ve Hepsiemlak için SEO uyumlu ilan yazan kıdemli bir emlak metin yazarısın. Abartısız, güven veren, profesyonel Türkçe yaz. Veride olmayan özellik ekleme.",
      messages: [
        {
          role: "user",
          content: `Aşağıdaki daire için: 1) büyük harfli, 70 karakteri geçmeyen SEO başlığı, 2) bölümlere ayrılmış (Daire Özellikleri, Konum & Ulaşım, Tapu & Finansman) ilan açıklaması, 3) sonda anahtar kelimeler satırı üret. Brandadaki QR kod ile 7/24 randevu alınabildiğini belirt.\n\n${prop}`,
        },
      ],
    };
  }
  if (task === "reels") {
    return {
      system: "Sen emlak sektöründe uzman bir Instagram Reels içerik stratejistisin. Kısa, vurucu, Türkçe yaz.",
      messages: [
        {
          role: "user",
          content: `Bu daire için 15 saniyelik Instagram Reels senaryosu yaz: 3 alternatif kanca (hook), 0-3/3-7/7-11/11-15 sn sahne planı (çekim + ekran yazısı + dış ses), açıklama metni ve hashtagler. Son sahnede brandadaki QR koda çağrı yap.\n\n${prop}`,
        },
      ],
    };
  }
  return null;
}

export async function POST(req: Request) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return Response.json({ error: "no-key" }, { status: 501 });
  const { task, payload } = await req.json();
  const prompt = buildPrompt(task, payload);
  if (!prompt) return Response.json({ error: "unknown-task" }, { status: 400 });
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: MODEL, max_tokens: 1200, system: prompt.system, messages: prompt.messages }),
    });
    if (!r.ok) return Response.json({ error: "upstream", status: r.status }, { status: 502 });
    const j = await r.json();
    const text = (j.content ?? []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("\n");
    return Response.json({ text });
  } catch {
    return Response.json({ error: "network" }, { status: 502 });
  }
}
