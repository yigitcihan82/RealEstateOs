"use client";
// Claude açıksa /api/ai kullanılır, değilse null döner → çağıran taraf yerel motora düşer.
let status: Promise<boolean> | null = null;

export function aiEnabled(): Promise<boolean> {
  if (!status) {
    status = fetch("/api/ai")
      .then((r) => r.json())
      .then((j) => !!j.enabled)
      .catch(() => false);
  }
  return status;
}

export async function callAI(task: "chat" | "listing" | "reels", payload: unknown): Promise<string | null> {
  if (!(await aiEnabled())) return null;
  try {
    const r = await fetch("/api/ai", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ task, payload }),
    });
    if (!r.ok) return null;
    const j = await r.json();
    return j.text || null;
  } catch {
    return null;
  }
}
