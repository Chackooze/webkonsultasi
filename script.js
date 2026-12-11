const DOSEN = ["Ibu Ica", "Ibu Jessica", "Ibu Micelle", "Ibu Livi", "Ibu Huang", "Ibu Lia"];

const form = document.getElementById("consultation-form");
const statusBox = document.getElementById("form-status");
const dateInput = document.getElementById("date");
const successPanel = document.getElementById("form-success");
const successId = document.getElementById("success-id");
const successText = document.getElementById("success-text");
const newRequestBtn = document.getElementById("new-request");

document.getElementById("year").textContent = new Date().getFullYear();

// Tanggal minimum = hari ini (zona lokal browser).
const now = new Date();
const localToday = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
dateInput.min = localToday;

// Animasi muncul saat di-scroll
if ("IntersectionObserver" in window) {
  const revealObserver = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add("in");
        revealObserver.unobserve(entry.target);
      }
    });
  }, { threshold: 0.12 });
  document.querySelectorAll(".reveal").forEach((el) => revealObserver.observe(el));
} else {
  document.querySelectorAll(".reveal").forEach((el) => el.classList.add("in"));
}

function setStatus(message, type = "") {
  statusBox.className = `form-status ${type}`.trim();
  statusBox.textContent = message;
}

function showSuccess(data, requestId) {
  successId.textContent = requestId || "-";
  successText.textContent = `Pengajuan untuk ${data.lecturerName} sudah dikirim ke email dosen. Cek inbox ${data.studentEmail} untuk email konfirmasi.`;
  form.hidden = true;
  successPanel.hidden = false;
  successPanel.focus();
}

function showForm() {
  successPanel.hidden = true;
  form.hidden = false;
  setStatus("");
  form.querySelector("[name='studentName']").focus();
}

form.addEventListener("input", (e) => e.target.classList?.remove("is-invalid"));

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  setStatus("");

  // Validasi bawaan browser + tandai kolom yang kosong
  const invalid = [...form.querySelectorAll("input, select, textarea")].filter((el) => !el.checkValidity());
  form.querySelectorAll(".is-invalid").forEach((el) => el.classList.remove("is-invalid"));
  if (invalid.length) {
    invalid.forEach((el) => el.classList.add("is-invalid"));
    invalid[0].focus();
    setStatus("Lengkapi kolom yang wajib diisi dengan format yang benar.", "error");
    return;
  }

  const data = Object.fromEntries(new FormData(form).entries());
  if (!DOSEN.includes(data.lecturerName)) {
    setStatus("Silakan pilih dosen dari daftar.", "error");
    return;
  }
  if (data.endTime <= data.startTime) {
    form.querySelector("[name='endTime']").classList.add("is-invalid");
    setStatus("Jam selesai harus setelah jam mulai.", "error");
    return;
  }
  if (data.date < localToday) {
    dateInput.classList.add("is-invalid");
    setStatus("Tanggal konsultasi tidak boleh sudah lewat.", "error");
    return;
  }

  const button = form.querySelector("button[type='submit']");
  button.disabled = true;
  button.querySelector("span").textContent = "Mengirim pengajuan...";
  setStatus(`Mengirim email pengajuan ke ${data.lecturerName}...`);

  try {
    const response = await fetch("/.netlify/functions/submit-consultation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "Pengajuan gagal dikirim. Silakan coba lagi.");

    setStatus("");
    form.reset();
    dateInput.min = localToday;
    showSuccess(data, result.requestId);
  } catch (error) {
    setStatus(error.message || "Terjadi kesalahan koneksi.", "error");
  } finally {
    button.disabled = false;
    button.querySelector("span").textContent = "Kirim pengajuan";
  }
});

newRequestBtn.addEventListener("click", showForm);

// === Chatbot sementara (riwayat hanya di memori browser) ===
const chatToggle = document.getElementById("chat-toggle");
const chatWindow = document.getElementById("chat-window");
const chatClose = document.getElementById("chat-close");
const chatReset = document.getElementById("chat-reset");
const chatMessages = document.getElementById("chat-messages");
const chatForm = document.getElementById("chat-form");
const chatInput = document.getElementById("chat-input");
const chatSend = document.getElementById("chat-send");
const chatSuggestions = document.getElementById("chat-suggestions");
const openChatBtn = document.getElementById("open-chat");

let chatHistory = [];

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatBotText(text) {
  return escapeHtml(text)
    .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
    .replace(/\n/g, "<br>");
}

function appendBubble(text, type = "bot") {
  const div = document.createElement("div");
  div.className = `chat-msg ${type}`;
  if (type.startsWith("bot")) div.innerHTML = formatBotText(text);
  else div.textContent = text;
  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;
  return div;
}

function initTemporaryChat() {
  chatHistory = [];
  chatMessages.innerHTML = "";
  appendBubble("Halo! Saya Asisten Mahasiswa Peer Polimedia. Ada yang bisa dibantu untuk menyiapkan topik atau catatan konsultasi dosen?");
}

function toggleChat(forceOpen) {
  const isOpen = typeof forceOpen === "boolean" ? forceOpen : !chatWindow.classList.contains("open");
  chatWindow.classList.toggle("open", isOpen);
  chatWindow.setAttribute("aria-hidden", String(!isOpen));
  chatToggle.setAttribute("aria-expanded", String(isOpen));
  if (isOpen) chatInput.focus();
}

async function sendChatMessage(userText) {
  const trimmed = userText.trim();
  if (!trimmed) return;

  appendBubble(trimmed, "user");
  chatHistory.push({ role: "user", parts: [{ text: trimmed }] });

  chatInput.value = "";
  chatInput.disabled = true;
  chatSend.disabled = true;
  const typingBubble = appendBubble("Mengetik...", "bot typing");

  try {
    const response = await fetch("/.netlify/functions/gemini-chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ history: chatHistory })
    });
    const result = await response.json().catch(() => ({}));
    typingBubble.remove();
    if (!response.ok || !result.reply) throw new Error(result.error || "Gagal menghubungi asisten AI.");

    appendBubble(result.reply, "bot");
    chatHistory.push({ role: "model", parts: [{ text: result.reply }] });
  } catch (error) {
    typingBubble.remove();
    chatHistory.pop();
    appendBubble(error.message || "Koneksi bermasalah. Silakan coba lagi.", "error");
  } finally {
    chatInput.disabled = false;
    chatSend.disabled = false;
    chatInput.focus();
  }
}

chatToggle.addEventListener("click", () => toggleChat());
chatClose.addEventListener("click", () => toggleChat(false));
chatReset.addEventListener("click", () => initTemporaryChat());
openChatBtn?.addEventListener("click", () => toggleChat(true));

chatForm.addEventListener("submit", (e) => {
  e.preventDefault();
  sendChatMessage(chatInput.value);
});

chatSuggestions.addEventListener("click", (e) => {
  const btn = e.target.closest("button[data-prompt]");
  if (btn && !chatSend.disabled) sendChatMessage(btn.dataset.prompt);
});

initTemporaryChat();

// Klik kartu dosen → pilih dosen di formulir lalu scroll ke formulir
const lecturerSelect = document.getElementById("lecturerName");
const lecturerCards = document.querySelectorAll(".lecturer-card");

function highlightLecturer(name) {
  lecturerCards.forEach((card) => {
    const active = card.dataset.dosen === name;
    card.classList.toggle("selected", active);
    card.setAttribute("aria-pressed", String(active));
  });
}

lecturerCards.forEach((card) => {
  card.addEventListener("click", () => {
    if (form.hidden) showForm();
    lecturerSelect.value = card.dataset.dosen;
    lecturerSelect.classList.remove("is-invalid");
    highlightLecturer(card.dataset.dosen);
    document.getElementById("formulir").scrollIntoView({ behavior: "smooth" });
    setTimeout(() => form.querySelector("[name='topic']").focus({ preventScroll: true }), 600);
  });
});
lecturerSelect.addEventListener("change", () => highlightLecturer(lecturerSelect.value));
form.addEventListener("reset", () => highlightLecturer(""));
