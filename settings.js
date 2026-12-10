const SUPABASE_URL = "https://iigudldfeithwpsazgof.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_jovHpI7xXf5BsEU4HksHbg_25WI_3hP";
const defaultSettings = {
  "siteTitle": "MasterScan",
  "subtitle": "ดูข้อมูลจำลองของเว็บไซต์",
  "scanButton": "เริ่มสแกน",
  "showFeatured": true,
  "featuredTitle": "เว็บไซต์แนะนำ",
  "featuredUrl": "",
  "featuredName": "MasterWorldBet",
  "websiteLabel": "ชื่อเว็บไซต์",
  "websitePlaceholder": "เช่น win555.com",
  "resultTitle": "ผลสแกนจำลอง",
  "statusLabel": "สถานะจำลอง",
  "winRateLabel": "อัตราชนะจำลอง",
  "modifiedLabel": "ปรับอัตราชนะ (จำลอง)",
  "serverLabel": "เซิร์ฟเวอร์จำลอง",
  "featuredOpen": "ดูข้อมูลจำลอง",
  "featuredClose": "ซ่อนข้อมูล",
  "loadingText": "กำลังโหลดข้อมูล…",
  "scanError": "ไม่สามารถเชื่อมต่อฐานข้อมูลได้"
};
const settingsEndpoint = SUPABASE_URL + "/rest/v1/masterscan_page_settings?id=eq.1&select=content";

function normalizeFeaturedUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return "";
  try {
    const url = new URL(value.trim());
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password
      && url.href.length <= 2048 ? url.href : "";
  } catch {
    return "";
  }
}

function validateSettings(...sources) {
  const settings = { ...defaultSettings };
  for (const source of sources) {
    for (const [key, fallback] of Object.entries(defaultSettings)) {
      const value = source?.[key];
      if (key === "featuredUrl") {
        if (typeof value === "string") settings[key] = normalizeFeaturedUrl(value);
        continue;
      }
      if (typeof fallback === "boolean" && typeof value === "boolean") settings[key] = value;
      if (typeof fallback === "string" && typeof value === "string" && value.trim()) {
        settings[key] = value.trim().slice(0, 120);
      }
    }
  }
  return settings;
}

async function loadSettings({ strict = false } = {}) {
  const [legacy, remote] = await Promise.allSettled([
    fetch("./site-settings.json", { cache: "no-cache" }).then(response => response.ok ? response.json() : {}),
    fetch(settingsEndpoint, {
      cache: "no-store",
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY }
    }).then(async response => {
      if (!response.ok) throw new Error("อ่านค่าการตั้งค่าไม่ได้");
      const [row] = await response.json();
      if (!row) throw new Error("ไม่พบแถวการตั้งค่า");
      return row.content;
    })
  ]);
  if (strict && remote.status === "rejected") throw remote.reason;
  return validateSettings(legacy.value, remote.value);
}

const adminSessionKey = "masterscan.admin-session.v2";

async function authRequest(path, { method = "GET", token, body } = {}) {
  const headers = { apikey: SUPABASE_PUBLISHABLE_KEY };
  if (token) headers.Authorization = "Bearer " + token;
  if (body) headers["Content-Type"] = "application/json";
  const response = await fetch(SUPABASE_URL + "/auth/v1/" + path, {
    method, headers, body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(10000)
  });
  if (!response.ok) {
    const error = new Error("Supabase Auth request failed");
    error.status = response.status;
    error.code = (await response.json().catch(() => ({}))).error_code;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

function readAdminSession() {
  try { return JSON.parse(localStorage.getItem(adminSessionKey)); }
  catch { return null; }
}

function storeAdminSession(session) {
  if (!session) localStorage.removeItem(adminSessionKey);
  else localStorage.setItem(adminSessionKey, JSON.stringify({
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at || Math.floor(Date.now() / 1000) + session.expires_in
  }));
}

async function getAdminToken() {
  const refreshIfNeeded = async () => {
    const session = readAdminSession();
    if (!session?.refresh_token) return "";
    if (session.expires_at > Date.now() / 1000 + 30) return session.access_token;
    try {
      const renewed = await authRequest("token?grant_type=refresh_token", {
        method: "POST", body: { refresh_token: session.refresh_token }
      });
      if (readAdminSession()?.refresh_token !== session.refresh_token) return "";
      storeAdminSession(renewed);
      return renewed.access_token;
    } catch (error) {
      if ([400, 401, 403].includes(error.status) && readAdminSession()?.refresh_token === session.refresh_token) storeAdminSession(null);
      throw error;
    }
  };
  return navigator.locks ? navigator.locks.request(adminSessionKey, refreshIfNeeded) : refreshIfNeeded();
}
