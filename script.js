const DURATION = 10;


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

function resultItem(label, value, { locked = false } = {}) {
  return `<div class="result-item${locked ? " result-item--locked" : ""}"><dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd></div>`;
}

let currentSettings = defaultSettings;
const pageSettings = loadSettings().then(settings => {
  currentSettings = settings;
  document.title = document.body.hasAttribute("data-admin-scanner")
    ? `สแกนสำหรับแอดมิน | ${settings.siteTitle}` : settings.siteTitle;
  if (settings.siteTitle !== defaultSettings.siteTitle) document.getElementById("pageTitle").textContent = settings.siteTitle;
  document.getElementById("pageSubtitle").textContent = settings.subtitle;
  document.getElementById("websiteLabel").textContent = settings.websiteLabel;
  input.placeholder = settings.websitePlaceholder;
  if (!button.disabled) button.textContent = settings.scanButton;
  return settings;
});

function renderFeatured(settings) {
  if (!settings.showFeatured) return "";
  return `
    <section class="featured">
      <div>
        <h3>${escapeHtml(settings.featuredTitle)}</h3>
        <p>${escapeHtml(settings.featuredName)}</p>
      </div>
      <button id="featuredButton" class="secondary" type="button" aria-expanded="false" aria-controls="featuredResult">${escapeHtml(settings.featuredOpen)}</button>
      ${settings.featuredUrl ? `<a href="${escapeHtml(settings.featuredUrl)}" target="_blank" rel="noopener noreferrer" style="color: var(--accent)">เปิดเว็บไซต์ ↗</a>` : ""}
      <div id="featuredResult" class="featured-result" aria-live="polite" hidden></div>
    </section>`;
}

async function showFeatured(event) {
  const toggle = event.currentTarget;
  const details = document.getElementById("featuredResult");
  if (!details.hidden) {
    details.hidden = true;
    toggle.setAttribute("aria-expanded", "false");
    toggle.textContent = currentSettings.featuredOpen;
    return;
  }

  details.hidden = false;
  toggle.setAttribute("aria-expanded", "true");
  toggle.textContent = currentSettings.featuredClose;
  toggle.disabled = true;
  details.textContent = currentSettings.loadingText;

  try {
    const record = await lookupFromSupabase("https://www.masterworldbet.com");
    if (!record) throw new Error("NO_RECORD");
    details.innerHTML = `<dl class="result-grid">
      ${resultItem(currentSettings.statusLabel, record.user_status === "LOCK" ? "⛔ LOCK · ล็อก (จำลอง)" : record.user_status, { locked: record.user_status === "LOCK" })}
      ${resultItem(currentSettings.winRateLabel, `${record.win_rate}%`)}
    </dl>`;
  } catch (error) {
    console.error(error);
    details.textContent = "โหลดข้อมูลไม่ได้ ลองซ่อนแล้วเปิดใหม่";
  } finally {
    toggle.disabled = false;
  }
}

const scanQuotaKey = "masterscan.public-scan-count";
const scanQuotaLimit = 2;
let pageScanCount = 0;

async function isSignedInAdmin() {
  try {
    const token = await getAdminToken();
    if (!token) return false;
    const user = await authRequest("user", { token });
    return user.app_metadata?.masterscan_admin === true;
  } catch {
    return false;
  }
}

const adminScanner = document.body.hasAttribute("data-admin-scanner");

function renderAdminAccess(allowed) {
  form.hidden = !allowed;
  document.getElementById("adminScanLogin").hidden = allowed;
  document.getElementById("adminScanStatus").textContent = allowed
    ? "โหมดแอดมิน · สแกนได้ไม่จำกัด"
    : "กรุณาเข้าสู่ระบบแอดมินในเบราว์เซอร์นี้ แล้วกลับมาเปิดหน้านี้อีกครั้ง";
}

if (adminScanner) {
  isSignedInAdmin().then(renderAdminAccess);
}

function reservePublicScan() {
  try {
    const stored = Number.parseInt(localStorage.getItem(scanQuotaKey) || "0", 10);
    if (Number.isSafeInteger(stored)) pageScanCount = Math.max(pageScanCount, stored);
    if (pageScanCount >= scanQuotaLimit) return false;
    localStorage.setItem(scanQuotaKey, String(pageScanCount + 1));
  } catch {
    if (pageScanCount >= scanQuotaLimit) return false;
  }
  pageScanCount += 1;
  return true;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (button.disabled) return;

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
  const signedInAdmin = adminScanner && await isSignedInAdmin();
  if (adminScanner && !signedInAdmin) {
    renderAdminAccess(false);
    input.disabled = false;
    button.disabled = false;
    return;
  }
  if (!adminScanner) {
    const allowed = navigator.locks
      ? await navigator.locks.request(scanQuotaKey, reservePublicScan).catch(reservePublicScan)
      : reservePublicScan();

    if (!allowed) {
      alertBox("คุณใช้สิทธิ์สแกนครบ 2 ครั้งในเบราว์เซอร์นี้แล้ว");
      input.disabled = false;
      button.disabled = false;
      return;
    }
  }
  button.textContent = "กำลังสแกน…";

  let seconds = DURATION;
  dynamic.innerHTML = `
    <div class="divider"></div>
    <section class="scan-state">
      <div class="scan-title"><span>กำลังโหลดข้อมูลของ </span><b>${escapeHtml(domain)}</b></div>
      <progress id="bar" class="scan-progress" max="${DURATION}" value="0" aria-label="เวลารอโดยประมาณ"></progress>
      <div class="scan-meta"><span id="scanPhase">กำลังเตรียมคำขอ</span><strong id="seconds">10s</strong></div>
      </section>`;

  const timer = setInterval(() => {
    seconds--;
    const secondsElement = document.getElementById("seconds");
    const progressBar = document.getElementById("bar");
    if (secondsElement) secondsElement.textContent = `${String(Math.max(seconds, 0)).padStart(2, "0")}s`;
    if (progressBar) progressBar.value = DURATION - seconds;
    if (seconds <= 0) clearInterval(timer);
  }, 1000);

  await new Promise(resolve => setTimeout(resolve, DURATION * 1000));

  document.getElementById("scanPhase").textContent = "กำลังขอข้อมูลจากฐานข้อมูล";
  document.getElementById("seconds").textContent = "";
  try {
    const record = await lookupFromSupabase(domain);
    if (!record) throw new Error("NO_RECORD");

    const settings = await pageSettings;
    dynamic.innerHTML = `
      <section class="result">
        <h2>${escapeHtml(settings.resultTitle)}</h2>
        <p class="domain-line">${escapeHtml(record.domain)}</p>
        <p class="scan-source"><span aria-hidden="true">✓</span> โหลดข้อมูลจากฐานข้อมูลแล้ว</p>
        <dl class="result-grid">
          ${resultItem(currentSettings.statusLabel, record.user_status === "LOCK" ? "⛔ LOCK · ล็อก (จำลอง)" : record.user_status, { locked: record.user_status === "LOCK" })}
          ${resultItem(currentSettings.winRateLabel, `${record.win_rate}%`)}
          ${resultItem(settings.modifiedLabel, record.win_rate_modified)}
          ${resultItem(settings.serverLabel, record.api_server)}
        </dl>
        ${renderFeatured(settings)}
      </section>`;

    document.getElementById("featuredButton")?.addEventListener("click", showFeatured);
  } catch (error) {
    console.error(error);
    dynamic.innerHTML = `<div class="divider"></div><div class="alert">${escapeHtml(currentSettings.scanError)}</div>`;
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
