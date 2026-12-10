const groups = [
  ["หัวเว็บและช่องสแกน", {siteTitle:"ชื่อเว็บ", subtitle:"คำอธิบายใต้ชื่อเว็บ", websiteLabel:"ป้ายช่องกรอก", websitePlaceholder:"ตัวอย่างในช่องกรอก", scanButton:"ข้อความปุ่มสแกน", scanError:"ข้อความเมื่อสแกนไม่สำเร็จ"}],
  ["ผลสแกน", {resultTitle:"หัวข้อผลสแกน", statusLabel:"ป้ายสถานะจำลอง", winRateLabel:"ป้ายอัตราชนะจำลอง", modifiedLabel:"ป้ายการปรับอัตราชนะจำลอง", serverLabel:"ป้ายเซิร์ฟเวอร์จำลอง"}],
  ["เว็บไซต์แนะนำ", {showFeatured:"แสดงการ์ดแนะนำ", featuredTitle:"หัวข้อการ์ด", featuredName:"ชื่อที่แสดง", featuredUrl:"ลิงก์เว็บไซต์แนะนำ (ไม่บังคับ)", featuredOpen:"ปุ่มเปิดข้อมูล", featuredClose:"ปุ่มซ่อนข้อมูล", loadingText:"ข้อความขณะโหลดข้อมูล"}]
];

const get = id => document.getElementById(id);
const login = get("login");
const editor = get("editor");
const settingsForm = get("settingsForm");
const message = get("message");
const signOut = get("signOut");
const controls = {};
let adminEmail = "";
const passwordPanel = get("passwordPanel");
const passwordForm = get("passwordForm");

for (const [title, fields] of groups) {
  const fieldset = document.createElement("fieldset");
  const legend = document.createElement("legend");
  legend.textContent = title;
  fieldset.append(legend);
  for (const [key, text] of Object.entries(fields)) {
    const label = document.createElement("label");
    label.htmlFor = key;
    label.textContent = text;
    const input = document.createElement("input");
    input.id = key;
    if (typeof defaultSettings[key] === "boolean") {
      input.type = "checkbox";
      label.prepend(input);
      fieldset.append(label);
    } else {
      input.type = key === "featuredUrl" ? "url" : "text";
      input.maxLength = key === "featuredUrl" ? 2048 : 120;
      input.required = key !== "featuredUrl";
      fieldset.append(label, input);
    }
    controls[key] = input;
  }
  get("fields").append(fieldset);
}

function formSettings() {
  return validateSettings(Object.fromEntries(Object.entries(controls).map(([key, input]) =>
    [key, input.type === "checkbox" ? input.checked : input.value]
  )));
}

function showPreview() {
  const values = formSettings();
  const preview = get("preview");
  preview.replaceChildren();
  const lines = [
    ["h3", values.siteTitle], ["p", values.subtitle],
    ["p", values.websiteLabel + " · " + values.websitePlaceholder],
    ["p", values.scanButton], ["h3", values.resultTitle],
    ["p", [values.statusLabel, values.winRateLabel, values.modifiedLabel, values.serverLabel].join(" · ")]
  ];
  if (values.showFeatured) {
    lines.push(["h3", values.featuredTitle], ["p", values.featuredName], ["p", values.featuredOpen + " / " + values.featuredClose]);
  }
  for (const [tag, text] of lines) {
    const node = document.createElement(tag);
    node.textContent = text;
    preview.append(node);
  }
}

function clearSession() {
  adminEmail = "";
  login.reset();
  login.hidden = false;
  editor.hidden = true;
  get("adminActions").hidden = true;
  passwordPanel.hidden = true;
  passwordForm.reset();
}

async function showEditor(user) {
  if (user?.app_metadata?.masterscan_admin !== true) throw new Error("บัญชีนี้ไม่มีสิทธิ์แก้หน้า MasterScan");
  const settings = await loadSettings({ strict: true });
  for (const [key, input] of Object.entries(controls)) {
    if (input.type === "checkbox") input.checked = settings[key];
    else input.value = settings[key];
  }
  adminEmail = user.email;
  login.reset();
  login.hidden = true;
  editor.hidden = false;
  get("adminActions").hidden = false;
  message.textContent = "";
  showPreview();
}

signOut.addEventListener("click", async () => {
  const token = readAdminSession()?.access_token;
  storeAdminSession(null);
  clearSession();
  message.textContent = "ออกจากระบบแล้ว";
  if (token) await authRequest("logout?scope=local", {method:"POST", token}).catch(() => {});
});

window.addEventListener("storage", event => {
  if (event.key === adminSessionKey && !event.newValue) clearSession();
});
settingsForm.addEventListener("input", showPreview);
controls.featuredUrl.addEventListener("input", () => controls.featuredUrl.setCustomValidity(""));

async function signIn(email, password) {
  return authRequest("token?grant_type=password", { method: "POST", body: { email, password } });
}

login.addEventListener("submit", async event => {
  event.preventDefault();
  const submit = login.querySelector("button");
  submit.disabled = true;
  message.textContent = "กำลังเข้าสู่ระบบ…";
  try {
    const session = await signIn(get("email").value.trim(), get("password").value);
    await showEditor(session.user);
    storeAdminSession(session);
  } catch (error) {
    message.textContent = error.status ? "เข้าสู่ระบบไม่ได้ กรุณาตรวจอีเมลและรหัสผ่าน" : error.message;
  } finally {
    get("password").value = "";
    submit.disabled = false;
  }
});

get("changePassword").addEventListener("click", () => {
  passwordPanel.hidden = !passwordPanel.hidden;
  get("changePassword").setAttribute("aria-expanded", String(!passwordPanel.hidden));
  if (passwordPanel.hidden) passwordForm.reset();
  else get("currentPassword").focus();
});

passwordForm.addEventListener("submit", async event => {
  event.preventDefault();
  const newPassword = get("newPassword").value;
  if (newPassword !== get("confirmPassword").value) {
    message.textContent = "รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน";
    return;
  }
  const submit = passwordForm.querySelector("button");
  submit.disabled = true;
  signOut.disabled = true;
  let verified = false;
  try {
    const session = await signIn(adminEmail, get("currentPassword").value);
    if (session.user?.app_metadata?.masterscan_admin !== true) throw new Error("สิทธิ์ผู้ดูแลหมดอายุ");
    verified = true;
    await authRequest("user", { method: "PUT", token: session.access_token, body: { password: newPassword } });
    storeAdminSession(session);
    passwordForm.reset();
    passwordPanel.hidden = true;
    get("changePassword").setAttribute("aria-expanded", "false");
    message.textContent = "เปลี่ยนรหัสผ่านแล้ว";
  } catch (error) {
    message.textContent = verified
      ? "เปลี่ยนรหัสผ่านไม่ได้ ลองรหัสใหม่ที่ยาวขึ้นและไม่ซ้ำรหัสเดิม"
      : "ยืนยันรหัสผ่านปัจจุบันไม่ได้ กรุณาลองอีกครั้ง";
  } finally {
    submit.disabled = false;
    signOut.disabled = false;
  }
});

async function restoreAdmin() {
  if (!readAdminSession()) return;
  login.hidden = true;
  message.textContent = "กำลังตรวจสอบเซสชัน…";
  try {
    const token = await getAdminToken();
    if (!token) throw new Error("กรุณาเข้าสู่ระบบใหม่");
    await showEditor(await authRequest("user", { token }));
  } catch {
    clearSession();
    message.textContent = "เปิดเซสชันเดิมไม่ได้ กรุณาเข้าสู่ระบบใหม่";
  }
}

restoreAdmin();

settingsForm.addEventListener("submit", async event => {
  event.preventDefault();
  if (controls.featuredUrl.value.trim() && !normalizeFeaturedUrl(controls.featuredUrl.value)) {
    controls.featuredUrl.setCustomValidity("กรุณาใส่ลิงก์เว็บไซต์ที่ขึ้นต้นด้วย https:// หรือ http://");
    controls.featuredUrl.reportValidity();
    return;
  }
  const submit = settingsForm.querySelector("button");
  submit.disabled = true;
  signOut.disabled = true;
  message.textContent = "กำลังบันทึก…";
  try {
    const accessToken = await getAdminToken();
    if (!accessToken) throw new Error("กรุณาเข้าสู่ระบบใหม่");
    const response = await fetch(settingsEndpoint, {
      method: "PATCH",
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: "Bearer " + accessToken,
        "Content-Type": "application/json",
        Prefer: "return=representation"
      },
      body: JSON.stringify({ content: formSettings() })
    });
    if (response.status === 401) {
      storeAdminSession(null);
      clearSession();
      throw new Error("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่");
    }
    if (!response.ok || !(await response.json()).length) throw new Error("บันทึกไม่ได้ กรุณาตรวจสิทธิ์แล้วลองอีกครั้ง");
    message.textContent = "บันทึกแล้ว ผู้เข้าชมจะเห็นค่าใหม่เมื่อโหลดหน้าเว็บ";
  } catch (error) {
    message.textContent = error.message;
  } finally {
    signOut.disabled = false;
    submit.disabled = false;
  }
});
