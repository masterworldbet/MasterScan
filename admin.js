const groups = [
  ["หัวเว็บและช่องสแกน", {siteTitle:"ชื่อเว็บ", subtitle:"คำอธิบายใต้ชื่อเว็บ", websiteLabel:"ป้ายช่องกรอก", websitePlaceholder:"ตัวอย่างในช่องกรอก", scanButton:"ข้อความปุ่มสแกน", scanError:"ข้อความเมื่อสแกนไม่สำเร็จ"}],
  ["ผลสแกน", {resultTitle:"หัวข้อผลสแกน", statusLabel:"ป้ายสถานะจำลอง", winRateLabel:"ป้ายอัตราชนะจำลอง", modifiedLabel:"ป้ายการปรับอัตราชนะจำลอง", serverLabel:"ป้ายเซิร์ฟเวอร์จำลอง"}],
  ["เว็บไซต์แนะนำ", {showFeatured:"แสดงการ์ดแนะนำ", featuredTitle:"หัวข้อการ์ด", featuredName:"ชื่อที่แสดง", featuredOpen:"ปุ่มเปิดข้อมูล", featuredClose:"ปุ่มซ่อนข้อมูล", loadingText:"ข้อความขณะโหลดข้อมูล"}]
];

const get = id => document.getElementById(id);
const login = get("login");
const editor = get("editor");
const settingsForm = get("settingsForm");
const message = get("message");
const signOut = get("signOut");
const controls = {};
let accessToken = "";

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
      input.type = "text";
      input.maxLength = 120;
      input.required = true;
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
  accessToken = "";
  rememberAdminSession("");
  login.reset();
  login.hidden = false;
  editor.hidden = true;
  signOut.hidden = true;
}
signOut.addEventListener("click", () => {
  clearSession();
  message.textContent = "ออกจากระบบแล้ว";
});
settingsForm.addEventListener("input", showPreview);

login.addEventListener("submit", async event => {
  event.preventDefault();
  const submit = login.querySelector("button");
  submit.disabled = true;
  message.textContent = "กำลังเข้าสู่ระบบ…";
  try {
    const response = await fetch(SUPABASE_URL + "/auth/v1/token?grant_type=password", {
      method: "POST",
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email: get("email").value.trim(), password: get("password").value })
    });
    if (!response.ok) throw new Error("เข้าสู่ระบบไม่ได้ กรุณาตรวจอีเมลและรหัสผ่าน");
    const session = await response.json();
    if (session.user?.app_metadata?.masterscan_admin !== true) throw new Error("บัญชีนี้ไม่มีสิทธิ์แก้หน้า MasterScan");
    const settings = await loadSettings({ strict: true });
    for (const [key, input] of Object.entries(controls)) {
      if (input.type === "checkbox") input.checked = settings[key];
      else input.value = settings[key];
    }
    accessToken = session.access_token;
    rememberAdminSession(accessToken);
    login.reset();
    login.hidden = true;
    editor.hidden = false;
    signOut.hidden = false;
    message.textContent = "";
    showPreview();
  } catch (error) {
    message.textContent = error.message;
  } finally {
    get("password").value = "";
    submit.disabled = false;
  }
});

settingsForm.addEventListener("submit", async event => {
  event.preventDefault();
  const submit = settingsForm.querySelector("button");
  submit.disabled = true;
  signOut.disabled = true;
  message.textContent = "กำลังบันทึก…";
  try {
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
