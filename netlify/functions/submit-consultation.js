// Skenario 01 — meneruskan pengajuan dari website ke webhook n8n.
// n8n yang mengirim email ke dosen, email konfirmasi ke mahasiswa, dan notifikasi Discord.

const DOSEN = ["Ibu Ica", "Ibu Jessica", "Ibu Micelle", "Ibu Livi", "Ibu Huang", "Ibu Lia"];
const REQUIRED = ["studentName", "studentEmail", "lecturerName", "topic", "date", "startTime", "endTime"];

const json = (statusCode, body) => ({
  statusCode,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body)
});

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") return json(405, { error: "Method not allowed" });

  const webhookUrl = process.env.N8N_WEBHOOK_URL;
  if (!webhookUrl) return json(500, { error: "N8N_WEBHOOK_URL belum dikonfigurasi di Netlify." });

  let data;
  try {
    data = JSON.parse(event.body || "{}");
  } catch {
    return json(400, { error: "Format data tidak valid." });
  }

  const clean = (v, max = 1000) => String(v ?? "").trim().slice(0, max);
  const payload = {
    studentName: clean(data.studentName, 100),
    studentEmail: clean(data.studentEmail, 150),
    lecturerName: clean(data.lecturerName, 120),
    topic: clean(data.topic, 180),
    date: clean(data.date, 10),
    startTime: clean(data.startTime, 5),
    endTime: clean(data.endTime, 5),
    notes: clean(data.notes, 1000)
  };

  const missing = REQUIRED.filter((k) => !payload[k]);
  if (missing.length) return json(400, { error: `Data belum lengkap: ${missing.join(", ")}` });
  if (!DOSEN.includes(payload.lecturerName)) return json(400, { error: "Dosen tidak ada di daftar." });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.studentEmail)) return json(400, { error: "Email mahasiswa tidak valid." });
  // Sesi 1 jam antara 09.00 dan 17.00 WIB
  const sesi = /^(0[9]|1[0-6]):00$/.test(payload.startTime) ? Number(payload.startTime.slice(0, 2)) : null;
  if (sesi === null || payload.endTime !== `${String(sesi + 1).padStart(2, "0")}:00`) {
    return json(400, { error: "Sesi harus 1 jam antara 09.00 dan 17.00 WIB." });
  }

  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    const result = await response.json().catch(() => ({}));

    if (!response.ok || result.success === false) {
      return json(502, { error: result.error || "n8n gagal memproses pengajuan. Coba lagi beberapa saat." });
    }

    return json(200, {
      success: true,
      requestId: result.requestId,
      message: result.message || "Pengajuan terkirim ke email dosen."
    });
  } catch (error) {
    return json(502, { error: "Tidak dapat terhubung ke server otomasi (n8n)." });
  }
};
