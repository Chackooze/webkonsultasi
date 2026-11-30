// Skenario 03 — chatbot Asisten Mahasiswa.
// Jika N8N_CHAT_WEBHOOK_URL diisi, pesan diteruskan ke workflow n8n (Webhook → Gemini API).
// Jika tidak, function memanggil Gemini API langsung (butuh GEMINI_API_KEY) sebagai cadangan.

const MODELS = ["gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-3-flash-preview"];

const SYSTEM_PROMPT =
  "Kamu adalah Asisten Virtual Peer Polimedia (Politeknik Negeri Media Kreatif). " +
  "Tugasmu membantu mahasiswa menyiapkan pengajuan konsultasi dosen: merumuskan topik konsultasi yang jelas, menyusun poin pertanyaan bimbingan/tugas akhir, memberi tips etika menghubungi dosen, dan menjelaskan cara mengisi formulir di halaman ini. " +
  "Dosen yang tersedia: Ibu Ica, Ibu Jessica, Ibu Micelle, Ibu Livi, Ibu Huang, Ibu Lia. " +
  "Setelah formulir dikirim, pengajuan masuk ke email dosen dan mahasiswa menerima email konfirmasi. " +
  "Gunakan bahasa Indonesia yang ramah, ringkas, sopan, dan terstruktur. Jangan mengarang jadwal dosen.";

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body)
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function viaN8n(url, history) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ history })
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.reply) throw new Error(data.error || "Workflow chatbot n8n tidak merespons.");
  return data.reply;
}

async function viaGemini(apiKey, history) {
  const payload = {
    systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
    contents: history,
    generationConfig: { temperature: 0.7, maxOutputTokens: 1024 }
  };
  let lastError = null;
  for (let i = 0; i < MODELS.length; i++) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODELS[i]}:generateContent`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
          body: JSON.stringify(payload)
        }
      );
      const data = await response.json();
      const reply = data.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("");
      if (response.ok && reply) return reply;
      lastError = new Error(data.error?.message || `HTTP ${response.status}`);
    } catch (err) {
      lastError = err;
    }
    if (i < MODELS.length - 1) await sleep(500);
  }
  throw lastError || new Error("Gagal mendapatkan balasan dari server AI.");
}

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method Not Allowed" });

  let history;
  try {
    ({ history } = JSON.parse(event.body || "{}"));
  } catch {
    return json(400, { error: "Format pesan tidak valid." });
  }
  if (!Array.isArray(history) || history.length === 0) return json(400, { error: "Riwayat pesan tidak valid." });
  const recent = history.slice(-16);

  const n8nUrl = process.env.N8N_CHAT_WEBHOOK_URL;
  const apiKey = process.env.GEMINI_API_KEY;

  try {
    if (n8nUrl) return json(200, { reply: await viaN8n(n8nUrl, recent) });
    if (apiKey) return json(200, { reply: await viaGemini(apiKey, recent) });
    return json(500, { error: "Atur N8N_CHAT_WEBHOOK_URL atau GEMINI_API_KEY di Netlify." });
  } catch (error) {
    const msg = error.message || "";
    const busy = /high demand|503|429|overloaded/i.test(msg);
    return json(503, {
      error: busy
        ? "Server AI sedang padat. Tunggu beberapa detik lalu kirim ulang pesanmu."
        : msg || "Terjadi kesalahan pada server chatbot."
    });
  }
};
