/**
 * Client layanan AI/RAG eksternal — SATU LAYANAN TERPISAH PER TOOL
 * (desain awal Arjuna Insight):
 *   - "documents" (Persiapan Dokumen Akreditasi) → AI_DOCUMENTS_*
 *   - "medical"   (Audit Rekam Medis)            → AI_MEDICAL_*
 *
 * Backend LMS TIDAK mengelola AI/RAG/model/prompt apa pun — hanya RELAY:
 * terima pertanyaan dari UI, teruskan apa adanya ke layanan milik tool
 * terkait, kembalikan jawaban. Persona, prompt, pemilihan model, dan
 * knowledge adalah urusan internal layanan tersebut (karena itu tidak
 * ada system prompt / env "model" di sini).
 *
 * AI_*_BASE_URL = URL endpoint LENGKAP milik layanan (bentuk jalur apa
 * pun). Respons dibaca gaya OpenAI: choices[0].message.content.
 *
 * Layanan belum dikonfigurasi / gagal → null (pemanggil memunculkan
 * error 503 jujur; saldo tidak terpotong).
 */

export const DEFAULT_TIMEOUT_MS = 120_000;

/** Kredensial layanan eksternal milik tool terkait (base URL + API key). */
function credentialFor(tool: 'documents' | 'medical'): {
  baseUrl: string;
  apiKey: string;
} {
  const baseUrl = (
    tool === 'medical'
      ? process.env.AI_MEDICAL_BASE_URL
      : process.env.AI_DOCUMENTS_BASE_URL
  )?.trim();
  const apiKey = (
    tool === 'medical'
      ? process.env.AI_MEDICAL_API_KEY
      : process.env.AI_DOCUMENTS_API_KEY
  )?.trim();
  return { baseUrl: baseUrl ?? '', apiKey: apiKey ?? '' };
}

export async function askExternalAi(
  userText: string,
  tool: 'documents' | 'medical' = 'medical',
  timeoutMs: number = Number(
    process.env.AI_SERVICE_TIMEOUT_MS ?? DEFAULT_TIMEOUT_MS,
  ),
): Promise<string | null> {
  const { baseUrl, apiKey } = credentialFor(tool);
  if (!baseUrl || !apiKey) return null; // layanan tool ini belum diisi
  try {
    // TANPA konsep model/system prompt/jalur tetap: backend hanya
    // POST pertanyaan apa adanya ke URL endpoint LENGKAP milik layanan
    // (AI_*_BASE_URL) — bentuk jalur ditentukan layanan tujuan.
    const res = await fetch(baseUrl.replace(/\/$/, ''), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        messages: [{ role: 'user', content: userText }],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const reply = (data.choices?.[0]?.message?.content ?? '').trim();
    return reply || null;
  } catch (err) {
    console.warn(`[AiService:${tool}] Layanan tidak dapat dihubungi:`, err);
    return null;
  }
}
