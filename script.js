const DURATION = 10;

const SUPABASE_URL = "https://iigudldfeithwpsazgof.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_jovHpI7xXf5BsEU4HksHbg_25WI_3hP";

const input = document.getElementById("website");
const form = document.getElementById("scanForm");
const button = document.getElementById("scanButton");
const dynamic = document.getElementById("dynamic");

function alertBox(message) {
  dynamic.innerHTML = `<div class="divider"></div><div class="alert"><strong>⚠️ คำเตือน / WARNING</strong><span>${escapeHtml(message)}</span></div>`;
}

const BLOCKED_INPUTS = new Set([
  "test", "testing", "test123", "abc", "abcd", "hello", "hello123",
  "aaa", "aaaa", "bbb", "123", "1234", "12345",
  "demo", "demo123", "sample", "example", "example123",
  "qwerty", "asdf", "asdfgh", "xxx", "xxxx", "foo", "bar",
  "foobar", "website", "web", "google", "youtube", "facebook",
  "instagram", "tiktok", "twitter", "x", "linkedin", "reddit",
  "wikipedia", "yahoo", "bing", "whatsapp", "telegram", "netflix",
  "amazon", "shopee", "lazada", "chatgpt", "openai"
]);

function isBlockedInput(raw) {
  const value = String(raw ?? "").trim().toLowerCase();
  if (!value) return true;

  // Check the simple name the user typed, plus a normalized hostname.
  const withoutProtocol = value
    .replace(/^https?:\/\//i, "")
    .split(/[/?#]/)[0]
    .replace(/^www\./i, "")
    .replace(/\.$/, "");

  const hostname = withoutProtocol.split(":")[0];
  const shortName = hostname.split(".")[0];

  return BLOCKED_INPUTS.has(value) ||
    BLOCKED_INPUTS.has(hostname) ||
    BLOCKED_INPUTS.has(shortName);
}

function normalizeDomain(raw) {
  let value = String(raw ?? "").trim().toLowerCase();

  if (!value) return null;

  // MasterScan accepts English/ASCII website names only.
  if (!/^[\x00-\x7F]+$/.test(value)) return null;

  // Remove protocol and anything after the hostname.
  value = value
    .replace(/^https?:\/\//i, "")
    .split(/[/?#]/)[0]
    .trim()
    .replace(/^www\./i, "");

  // Remove an accidental trailing dot.
  value = value.replace(/\.$/, "");

  if (!value) return null;

  // Short name: win555 -> win555.com
  if (/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(value)) {
    value += ".com";
  }

  // Standard hostname validation.
  const labels = value.split(".");
  if (labels.length < 2) return null;

  const validLabel = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
  if (labels.some(label => !validLabel.test(label))) return null;

  const tld = labels[labels.length - 1];
  if (!/^[a-z]{2,63}$/i.test(tld)) return null;

  if (value.length > 253) return null;

  return `https://www.${value}`;
}

async function lookupFromSupabase(domain) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/masterscan_scan`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "apikey": SUPABASE_PUBLISHABLE_KEY
    },
    body: JSON.stringify({ p_domain: domain })
  });

  const text = await response.text();
  if (!response.ok) {
    let message = "SUPABASE ERROR";
    try {
      const data = JSON.parse(text);
      message = data.message || data.error || message;
    } catch (_) {}
    throw new Error(message);
  }

  const data = JSON.parse(text);
  return Array.isArray(data) ? data[0] : data;
}

function resultItem(label, value) {
  return `<div class="result-item"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`;
}

const defaultSettings = {
  "subtitle": "ดูข้อมูลจำลองของเว็บไซต์",
  "scanButton": "เริ่มสแกน",
  "showFeatured": true,
  "featuredTitle": "เว็บไซต์แนะนำ",
  "featuredName": "MasterWorldBet"
};
const pageSettings = fetch("./site-settings.json", { cache: "no-cache" })
  .then(response => response.ok ? response.json() : {})
  .then(settings => {
    const result = { ...defaultSettings };
    for (const key of Object.keys(defaultSettings)) {
      const value = settings?.[key];
      if (typeof value === "boolean" && typeof result[key] === "boolean") result[key] = value;
      if (typeof value === "string" && typeof result[key] === "string" && value.trim()) {
        result[key] = value.trim().slice(0, 120);
      }
    }
    return result;
  })
  .catch(() => defaultSettings);

pageSettings.then(settings => {
  document.getElementById("pageSubtitle").textContent = settings.subtitle;
  if (!button.disabled) button.textContent = settings.scanButton;
});

function renderFeatured(settings) {
  if (!settings.showFeatured) return "";
  return `
    <section class="featured">
      <div>
        <h3>${escapeHtml(settings.featuredTitle)}</h3>
        <p>${escapeHtml(settings.featuredName)}</p>
      </div>
      <button id="featuredButton" class="secondary" type="button" aria-expanded="false" aria-controls="featuredResult">ดูข้อมูลจำลอง</button>
      <div id="featuredResult" class="featured-result" aria-live="polite" hidden></div>
    </section>`;
}

async function showFeatured(event) {
  const toggle = event.currentTarget;
  const details = document.getElementById("featuredResult");
  if (!details.hidden) {
    details.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    toggle.textContent = "ดูข้อมูลจำลอง";
    return;
  }

  details.hidden = false;
  toggle.setAttribute("aria-expanded", "true");
  toggle.textContent = "ซ่อนข้อมูล";
  toggle.disabled = true;
  details.textContent = "กำลังโหลดข้อมูล…";

  try {
    const record = await lookupFromSupabase("https://www.masterworldbet.com");
    if (!record) throw new Error("NO_RECORD");
    details.innerHTML = `<dl class="result-grid">
      ${resultItem("สถานะจำลอง", record.user_status)}
      ${resultItem("อัตราชนะจำลอง", `${record.win_rate}%`)}
    </dl>`;
  } catch (error) {
    console.error(error);
    details.textContent = "โหลดข้อมูลไม่ได้ ลองซ่อนแล้วเปิดใหม่";
  } finally {
    toggle.disabled = false;
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  if (isBlockedInput(input.value)) {
    alertBox("กรุณากรอกชื่อเว็บไซต์ที่คุณกำลังใช้งานอยู่");
    return;
  }

  const domain = normalizeDomain(input.value);
  if (!domain) {
    alertBox("กรุณากรอกชื่อเว็บไซต์ที่คุณกำลังใช้งานอยู่");
    return;
  }

  input.disabled = true;
  button.disabled = true;
  button.textContent = "กำลังสแกน…";

  let seconds = DURATION;
  dynamic.innerHTML = `
    <div class="divider"></div>
    <section class="scan-state">
      <div class="scan-title"><span>กำลังโหลดข้อมูลของ </span><b>${escapeHtml(domain)}</b></div>
      <div class="progress-track"><div id="bar" class="progress-bar"></div></div>
      <div class="scan-meta"><span>เหลือเวลาโดยประมาณ</span><strong id="seconds">10s</strong></div>
      </section>`;

  const timer = setInterval(() => {
    seconds--;
    const secondsElement = document.getElementById("seconds");
    const progressBar = document.getElementById("bar");
    if (secondsElement) secondsElement.textContent = `${String(Math.max(seconds, 0)).padStart(2, "0")}s`;
    if (progressBar) progressBar.style.width = `${((DURATION - seconds) / DURATION) * 100}%`;
    if (seconds <= 0) clearInterval(timer);
  }, 1000);

  await new Promise(resolve => setTimeout(resolve, DURATION * 1000));

  try {
    const record = await lookupFromSupabase(domain);
    if (!record) throw new Error("NO_RECORD");

    const settings = await pageSettings;
    dynamic.innerHTML = `
      <section class="result">
        <h2>ผลสแกนจำลอง</h2>
        <p class="domain-line">${escapeHtml(record.domain)}</p>
        <dl class="result-grid">
          ${resultItem("สถานะจำลอง", record.user_status)}
          ${resultItem("อัตราชนะจำลอง", `${record.win_rate}%`)}
          ${resultItem("ปรับอัตราชนะ (จำลอง)", record.win_rate_modified)}
          ${resultItem("เซิร์ฟเวอร์จำลอง", record.api_server)}
        </dl>
        ${renderFeatured(settings)}
      </section>`;

    document.getElementById("featuredButton")?.addEventListener("click", showFeatured);
  } catch (error) {
    console.error(error);
    dynamic.innerHTML = `<div class="divider"></div><div class="alert">[!] ไม่สามารถเชื่อมต่อฐานข้อมูลได้</div>`;
  }

  input.disabled = false;
  button.disabled = false;
  button.textContent = (await pageSettings).scanButton;
});

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  }[character]));
}
