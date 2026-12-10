const SUPABASE_URL = "https://iigudldfeithwpsazgof.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_jovHpI7xXf5BsEU4HksHbg_25WI_3hP";
const defaultSettings = {
  "siteTitle": "MasterScan",
  "subtitle": "ดูข้อมูลจำลองของเว็บไซต์",
  "scanButton": "เริ่มสแกน",
  "showFeatured": true,
  "featuredTitle": "เว็บไซต์แนะนำ",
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

function validateSettings(...sources) {
  const settings = { ...defaultSettings };
  for (const source of sources) {
    for (const [key, fallback] of Object.entries(defaultSettings)) {
      const value = source?.[key];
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

const adminSessionKey = "masterscan.admin-session";

function rememberAdminSession(token) {
  try {
    if (token) sessionStorage.setItem(adminSessionKey, token);
    else sessionStorage.removeItem(adminSessionKey);
  } catch {
    // The current admin form can still operate with its in-memory session.
  }
}
