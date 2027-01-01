const cloud = window.cloudLauncher;
const grid = document.querySelector("#grid");
const itemCount = document.querySelector("#itemCount");
const appStatus = document.querySelector("#appStatus");
const search = document.querySelector("#search");
const backdrop = document.querySelector("#modalBackdrop");
const form = document.querySelector("#linkForm");
const linkId = document.querySelector("#linkId");
const linkName = document.querySelector("#linkName");
const linkUrl = document.querySelector("#linkUrl");
const formError = document.querySelector("#formError");
const modalTitle = document.querySelector("#modalTitle");
const modalEyebrow = document.querySelector("#modalEyebrow");
const robloxSettingsBackdrop = document.querySelector("#robloxSettingsBackdrop");
const robloxSettingsForm = document.querySelector("#robloxSettingsForm");
const robloxFps = document.querySelector("#robloxFps");
const robloxGraphics = document.querySelector("#robloxGraphics");
const robloxWidth = document.querySelector("#robloxWidth");
const robloxHeight = document.querySelector("#robloxHeight");
const robloxFullscreen = document.querySelector("#robloxFullscreen");
const robloxSettingsStatus = document.querySelector("#robloxSettingsStatus");
const coverFile = document.querySelector("#coverFile");
const coverPreview = document.querySelector("#coverPreview");
const removeCover = document.querySelector("#removeCover");
const authShell = document.querySelector("#authShell");
const appShell = document.querySelector("#appShell");
const authForm = document.querySelector("#authForm");
const authTitle = document.querySelector("#authTitle");
const authStatus = document.querySelector("#authStatus");
const authUsername = document.querySelector("#authUsername");
const authEmail = document.querySelector("#authEmail");
const authPassword = document.querySelector("#authPassword");
const usernameField = document.querySelector("#usernameField");
const authSubmit = document.querySelector("#authSubmit");
const toggleAuthMode = document.querySelector("#toggleAuthMode");
const adminSystemBackdrop = document.querySelector("#adminSystemBackdrop");
const adminSystemStatus = document.querySelector("#adminSystemStatus");
const adminUsers = document.querySelector("#adminUsers");
const adminUserDetail = document.querySelector("#adminUserDetail");
const themeToggle = document.querySelector("#themeToggle");
const themeIcon = document.querySelector("#themeIcon");

let links = [];
let currentProfile = null;
let users = [];
let selectedUserId = null;
let isSignUp = false;
let activeSettingsLink = null;
let selectedCoverFile = null;
let coverRemoved = false;
let coverPreviewObjectUrl = null;
const colors = ["#7357f5", "#2b91e3", "#29a69a", "#d66a45", "#9b62d0", "#be9b35"];

function setTheme(theme) {
  const selectedTheme = theme === "light" ? "light" : "dark";
  document.body.dataset.theme = selectedTheme;
  localStorage.setItem("launcher-theme", selectedTheme);
  const nextTheme = selectedTheme === "dark" ? "light" : "dark";
  themeIcon.textContent = nextTheme === "light" ? "☀" : "☾";
  themeToggle.setAttribute(
    "aria-label",
    nextTheme === "light" ? "เปลี่ยนเป็นธีมสว่าง" : "เปลี่ยนเป็นธีมมืด",
  );
  themeToggle.title = nextTheme === "light" ? "เปลี่ยนเป็นธีมสว่าง" : "เปลี่ยนเป็นธีมมืด";
}

setTheme(localStorage.getItem("launcher-theme") || "dark");
themeToggle.addEventListener("click", () => {
  setTheme(document.body.dataset.theme === "dark" ? "light" : "dark");
});

function escapeHtml(value) {
  const element = document.createElement("div");
  element.textContent = String(value ?? "");
  return element.innerHTML;
}

function normalizeUrl(value) {
  const trimmed = value.trim();
  return /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

function showAuth(message = "") {
  currentProfile = null;
  appShell.hidden = true;
  authShell.hidden = false;
  document.querySelector("#openRobloxSettings").style.display = "none";
  authStatus.textContent = message;
}

function showApp(profile) {
  currentProfile = profile;
  authShell.hidden = true;
  appShell.hidden = false;
  document.querySelector("#signedInUser").textContent = `· ${profile.username}`;
  document.querySelector("#openRobloxSettings").style.display =
    profile.role === "admin" ? "flex" : "none";
}

async function enterApp() {
  const profile = await cloud.profile();
  if (profile.banned) throw new Error("บัญชีนี้ถูกระงับการใช้งาน");
  currentProfile = profile;
  showApp(profile);
  links = await cloud.loadLinks();
  render();
}

async function finishAuthentication() {
  await enterApp();
  authPassword.value = "";
}

function openModal(link = null) {
  linkId.value = link?.id ?? "";
  linkName.value = link?.name ?? "";
  linkUrl.value = link?.url ?? "";
  formError.textContent = "";
  modalTitle.textContent = link ? "แก้ไขรายการ" : "สร้างรายการ";
  modalEyebrow.textContent = link ? "EDIT LINK" : "NEW LINK";
  backdrop.hidden = false;
  linkName.focus();
}

function closeModal() {
  backdrop.hidden = true;
  form.reset();
  formError.textContent = "";
}

function setCoverPreview(source, canRemove = false) {
  if (coverPreviewObjectUrl) {
    URL.revokeObjectURL(coverPreviewObjectUrl);
    coverPreviewObjectUrl = null;
  }
  coverPreview.hidden = !source;
  coverPreview.src = source || "";
  removeCover.hidden = !canRemove;
}

function openRobloxSettings(settings, link) {
  activeSettingsLink = link;
  selectedCoverFile = null;
  coverRemoved = false;
  coverFile.value = "";
  robloxFps.value = settings.fps;
  robloxGraphics.value = settings.graphics;
  robloxWidth.value = settings.resolutionWidth;
  robloxHeight.value = settings.resolutionHeight;
  robloxFullscreen.checked = settings.fullscreen;
  const existingCover = safeCoverUrl(link.cover_url) ? link.cover_url : "";
  setCoverPreview(existingCover, Boolean(existingCover));
  robloxSettingsStatus.textContent = "";
  robloxSettingsBackdrop.hidden = false;
  robloxFps.focus();
}

function closeRobloxSettings() {
  robloxSettingsBackdrop.hidden = true;
  robloxSettingsStatus.textContent = "";
  setCoverPreview("");
  activeSettingsLink = null;
  selectedCoverFile = null;
  coverRemoved = false;
}

function render() {
  const query = search.value.trim().toLowerCase();
  const visible = links.filter((link) => link.name.toLowerCase().includes(query));
  itemCount.textContent = `${visible.length} รายการ`;

  if (!visible.length) {
    grid.innerHTML = `
      <div class="empty">
        <div>
          <strong>${links.length ? "ไม่พบรายการ" : "ยังไม่มีรายการ"}</strong>
          ${links.length ? "ลองค้นหาด้วยคำอื่น" : "กดสร้างรายการเพื่อเพิ่มลิงก์แรก"}
        </div>
      </div>`;
    return;
  }

  grid.innerHTML = visible.map((link, index) => `
    <article class="card" data-id="${escapeHtml(link.id)}">
      <button class="card-launch" type="button" aria-label="เปิด ${escapeHtml(link.name)}">
        <span class="card-art">
          ${safeCoverUrl(link.cover_url)
    ? `<img class="cover-image" src="${escapeHtml(link.cover_url)}" alt="" />`
    : `<span class="icon" style="--card-color:${colors[index % colors.length]}">${escapeHtml(link.name.charAt(0).toUpperCase())}</span>`}
        </span>
        <span class="card-name">${escapeHtml(link.name)}</span>
      </button>
      <div class="card-actions">
        <button class="small-button play" type="button" title="เล่น">▶ Play</button>
        <button class="small-button settings" type="button" title="ตั้งค่า Roblox">⚙</button>
        <button class="small-button edit" type="button" title="แก้ไข">✎</button>
        <button class="small-button delete" type="button" title="ลบ">×</button>
      </div>
    </article>
  `).join("");
}

  function safeCoverUrl(value) {
    if (!value) return false;
    try {
      const cover = new URL(value);
      const supabase = new URL(window.LAUNCHER_SUPABASE_CONFIG.url);
      return cover.origin === supabase.origin
        && cover.pathname.startsWith("/storage/v1/object/public/link-covers/");
    } catch {
      return false;
    }
  }

async function persistLinks(nextLinks) {
  const result = await cloud.saveLinks(nextLinks);
  links = nextLinks;
  render();
  appStatus.textContent = result.cleanupWarnings.length
    ? `ลบรายการแล้ว แต่ลบไฟล์รูปปกเก่าไม่สำเร็จ: ${result.cleanupWarnings[0]}`
    : "";
  appStatus.hidden = !appStatus.textContent;
}

async function playLink(link) {
  try {
    const result = await window.launcher.openLink(link.url);
    if (!result.ok) throw new Error(result.message || "เปิดลิงก์ไม่สำเร็จ");
    try {
      await cloud.logLaunch(link);
      appStatus.hidden = true;
      appStatus.textContent = "";
    } catch (error) {
      appStatus.textContent = `เปิดลิงก์แล้ว แต่บันทึกประวัติไม่สำเร็จ: ${error.message}`;
      appStatus.hidden = false;
    }
  } catch (error) {
    appStatus.textContent = `เปิดลิงก์ไม่สำเร็จ: ${error.message}`;
    appStatus.hidden = false;
  }
}

grid.addEventListener("click", async (event) => {
  const card = event.target.closest(".card");
  if (!card) return;
  const link = links.find((item) => item.id === card.dataset.id);
  if (!link) return;

  try {
    if (event.target.closest(".delete")) {
      await persistLinks(links.filter((item) => item.id !== link.id));
    } else if (event.target.closest(".edit")) {
      openModal(link);
    } else if (event.target.closest(".settings")) {
      const current = await window.launcher.loadRobloxSettings();
      openRobloxSettings(current.settings, link);
    } else if (event.target.closest(".play") || event.target.closest(".card-launch")) {
      await playLink(link);
    }
  } catch (error) {
    appStatus.textContent = `ดำเนินการไม่สำเร็จ: ${error.message}`;
    appStatus.hidden = false;
  }
});

document.querySelector("#openModal").addEventListener("click", () => openModal());
document.querySelector("#closeModal").addEventListener("click", closeModal);
document.querySelector("#cancelModal").addEventListener("click", closeModal);
backdrop.addEventListener("click", (event) => {
  if (event.target === backdrop) closeModal();
});
search.addEventListener("input", render);

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const name = linkName.value.trim();
  const rawUrl = linkUrl.value.trim();
  const url = normalizeUrl(rawUrl);

  if (!name || !rawUrl) {
    formError.textContent = "กรุณากรอกชื่อและลิงก์";
    return;
  }

  try {
    const parsed = new URL(url);
    if (!["http:", "https:", "steam:", "discord:", "minecraft:", "roblox:"].includes(parsed.protocol)) {
      throw new Error("ลิงก์นี้ไม่รองรับ");
    }
  } catch {
    formError.textContent = "กรุณาใส่ลิงก์ที่ถูกต้อง";
    return;
  }

  const updated = [...links];
  if (linkId.value) {
    const index = updated.findIndex((item) => item.id === linkId.value);
    if (index !== -1) updated[index] = { ...updated[index], name, url };
  } else {
    updated.unshift({ id: crypto.randomUUID(), name, url });
  }

  try {
    const result = await cloud.saveLinks(updated);
    links = updated;
    render();
    closeModal();
    appStatus.textContent = result.cleanupWarnings.length
      ? `บันทึกลิงก์แล้ว แต่ลบไฟล์รูปปกเก่าไม่สำเร็จ: ${result.cleanupWarnings[0]}`
      : "";
    appStatus.hidden = !appStatus.textContent;
  } catch (error) {
    formError.textContent = `บันทึกไม่สำเร็จ: ${error.message}`;
  }
});

document.querySelector("#saveLinkButton").addEventListener("click", (event) => {
  event.preventDefault();
  form.requestSubmit();
});

document.querySelector("#openRobloxSettings").addEventListener("click", async () => {
  if (currentProfile?.role !== "admin") return;
  adminSystemBackdrop.hidden = false;
  adminSystemStatus.textContent = "กำลังโหลดรายชื่อผู้ใช้...";
  adminUserDetail.hidden = true;
  try {
    users = await cloud.adminListUsers();
    adminSystemStatus.textContent = users.length ? `${users.length} บัญชีผู้ใช้` : "ยังไม่มีผู้ใช้";
    adminUsers.innerHTML = users.map((item) => `
      <button class="admin-user-row" type="button" data-user-id="${escapeHtml(item.id)}">
        <span>${escapeHtml(item.username)}${item.role === "admin" ? " · ADMIN" : ""}</span>
        <small>${item.banned ? "ถูกแบน" : "ใช้งานได้"} · ${new Date(item.created_at).toLocaleDateString()}</small>
      </button>
    `).join("");
  } catch (error) {
    adminSystemStatus.textContent = `โหลดผู้ใช้ไม่สำเร็จ: ${error.message}`;
  }
});

document.querySelector("#closeAdminSystem").addEventListener("click", () => {
  adminSystemBackdrop.hidden = true;
  adminUserDetail.hidden = true;
});

adminUsers.addEventListener("click", (event) => {
  const row = event.target.closest("[data-user-id]");
  if (!row) return;
  const selected = users.find((item) => item.id === row.dataset.userId);
  if (!selected) return;
  selectedUserId = selected.id;
  adminUserDetail.hidden = false;
  adminUserDetail.innerHTML = `
    <h3>${escapeHtml(selected.username)}</h3>
    <div>บัญชี: ${escapeHtml(selected.role)} · ${selected.banned ? "ถูกแบน" : "ใช้งานได้"}</div>
    <h4>ลิงก์ที่บันทึกไว้ (${selected.links.length})</h4>
    ${selected.links.length ? selected.links.map((item) => `
      <div class="admin-history-item">${escapeHtml(item.name)}<br /><small>${escapeHtml(item.url)}</small></div>
    `).join("") : "<p>ไม่มีลิงก์ที่บันทึก</p>"}
    <h4>ประวัติการเปิด (${selected.history.length})</h4>
    ${selected.history.length ? selected.history.map((item) => `
      <div class="admin-history-item">
        ${escapeHtml(item.link_name)}<br />
        <small>${escapeHtml(item.link_url)} · ${new Date(item.occurred_at).toLocaleString()}</small>
      </div>
    `).join("") : "<p>ไม่มีประวัติการเปิด</p>"}
    ${selected.role !== "admin" ? `<button class="save-button ban-button" id="toggleBan" type="button">${selected.banned ? "ยกเลิกแบน" : "แบนผู้ใช้"}</button>` : ""}
  `;

  const toggleBan = adminUserDetail.querySelector("#toggleBan");
  toggleBan?.addEventListener("click", async () => {
    toggleBan.disabled = true;
    try {
      await cloud.setBanned(selected.id, !selected.banned);
      selected.banned = !selected.banned;
      adminSystemStatus.textContent = selected.banned
        ? `แบน ${selected.username} แล้ว`
        : `ยกเลิกแบน ${selected.username} แล้ว`;
      adminUsers.querySelector(`[data-user-id="${CSS.escape(selected.id)}"] small`).textContent =
        selected.banned ? "ถูกแบน" : "ใช้งานได้";
      toggleBan.textContent = selected.banned ? "ยกเลิกแบน" : "แบนผู้ใช้";
    } catch (error) {
      adminSystemStatus.textContent = `เปลี่ยนสถานะไม่สำเร็จ: ${error.message}`;
      toggleBan.disabled = false;
    }
  });
});

document.querySelector("#robloxSettingsBackdrop").addEventListener("click", (event) => {
  if (event.target === robloxSettingsBackdrop) closeRobloxSettings();
});
document.querySelector("#closeRobloxSettings").addEventListener("click", closeRobloxSettings);
document.querySelector("#cancelRobloxSettings").addEventListener("click", closeRobloxSettings);

coverFile.addEventListener("change", async () => {
  const file = coverFile.files?.[0];
  if (!file) return;

  const allowedTypes = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
  if (!allowedTypes.has(file.type)) {
    coverFile.value = "";
    robloxSettingsStatus.textContent = "เลือกได้เฉพาะไฟล์ภาพ PNG, JPG, WEBP หรือ GIF";
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    coverFile.value = "";
    robloxSettingsStatus.textContent = "รูปภาพต้องมีขนาดไม่เกิน 5 MB";
    return;
  }

  const signature = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isPng = signature[0] === 0x89 && signature[1] === 0x50
    && signature[2] === 0x4e && signature[3] === 0x47;
  const isJpeg = signature[0] === 0xff && signature[1] === 0xd8 && signature[2] === 0xff;
  const isGif = String.fromCharCode(...signature.slice(0, 6)).match(/^GIF8[79]a$/);
  const isWebp = String.fromCharCode(...signature.slice(0, 4)) === "RIFF"
    && String.fromCharCode(...signature.slice(8, 12)) === "WEBP";
  const matchesType = (file.type === "image/png" && isPng)
    || (file.type === "image/jpeg" && isJpeg)
    || (file.type === "image/gif" && isGif)
    || (file.type === "image/webp" && isWebp);

  if (!matchesType) {
    coverFile.value = "";
    robloxSettingsStatus.textContent = "ไฟล์นี้ไม่ใช่ภาพชนิดที่รองรับ";
    return;
  }

  selectedCoverFile = file;
  coverRemoved = false;
  setCoverPreview(URL.createObjectURL(file), true);
  robloxSettingsStatus.textContent = "";
});

removeCover.addEventListener("click", () => {
  selectedCoverFile = null;
  coverRemoved = true;
  coverFile.value = "";
  setCoverPreview("");
  robloxSettingsStatus.textContent = "รูปปกจะถูกนำออกเมื่อบันทึก";
});

robloxSettingsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const settingsLink = activeSettingsLink;
  if (!settingsLink) {
    robloxSettingsStatus.textContent = "ไม่พบรายการที่ต้องการตั้งค่า";
    return;
  }

  robloxSettingsStatus.textContent = "กำลังบันทึก...";
  const saveButton = robloxSettingsForm.querySelector('button[type="submit"]');
  saveButton.disabled = true;
  let uploadedCover = null;
  let coverSaved = false;
  try {
    let updatedCoverUrl = settingsLink.cover_url || null;
    if (selectedCoverFile) {
      uploadedCover = await cloud.uploadCover(settingsLink.id, selectedCoverFile);
      updatedCoverUrl = uploadedCover.url;
    } else if (coverRemoved) {
      updatedCoverUrl = null;
    }

    const updatedLinks = links.map((link) => link.id === settingsLink.id
      ? { ...link, cover_url: updatedCoverUrl }
      : link);
    const saveResult = await cloud.saveLinks(updatedLinks);
    links = updatedLinks;
    coverSaved = true;
    if (!robloxSettingsBackdrop.hidden && activeSettingsLink?.id === settingsLink.id) {
      activeSettingsLink = links.find((link) => link.id === settingsLink.id);
    }
    render();

    await window.launcher.saveRobloxSettings({
      fps: Number(robloxFps.value),
      graphics: Number(robloxGraphics.value),
      resolutionWidth: Number(robloxWidth.value),
      resolutionHeight: Number(robloxHeight.value),
      fullscreen: robloxFullscreen.checked,
    });
    selectedCoverFile = null;
    coverRemoved = false;
    closeRobloxSettings();
    appStatus.textContent = saveResult.cleanupWarnings.length
      ? `บันทึกรูปปกแล้ว แต่ลบไฟล์รูปเก่าไม่สำเร็จ: ${saveResult.cleanupWarnings[0]}`
      : "";
    appStatus.hidden = !appStatus.textContent;
  } catch (error) {
    if (uploadedCover && !coverSaved) {
      try {
        await cloud.deleteCover(uploadedCover.path);
      } catch (cleanupError) {
        console.error("Could not remove unused uploaded cover:", cleanupError);
      }
    }
    robloxSettingsStatus.textContent = `บันทึกไม่สำเร็จ: ${error.message}`;
  } finally {
    saveButton.disabled = false;
  }
});

toggleAuthMode.addEventListener("click", () => {
  isSignUp = !isSignUp;
  authTitle.textContent = isSignUp ? "สร้างบัญชี" : "เข้าสู่ระบบ";
  authSubmit.textContent = isSignUp ? "สมัครบัญชี" : "เข้าสู่ระบบ";
  toggleAuthMode.textContent = isSignUp ? "มีบัญชีแล้ว? เข้าสู่ระบบ" : "สร้างบัญชีใหม่";
  usernameField.hidden = !isSignUp;
  authUsername.required = isSignUp;
  authPassword.autocomplete = isSignUp ? "new-password" : "current-password";
  authStatus.textContent = "";
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  authSubmit.disabled = true;
  authStatus.textContent = isSignUp ? "กำลังสร้างบัญชี..." : "กำลังเข้าสู่ระบบ...";
  try {
    if (isSignUp) {
      const result = await cloud.signUp(
        authEmail.value.trim(),
        authPassword.value,
        authUsername.value.trim(),
      );
      if (!result.access_token) {
        authStatus.textContent = "สร้างบัญชีแล้ว กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ";
        return;
      }
    } else {
      await cloud.signIn(authEmail.value.trim(), authPassword.value);
    }
    await finishAuthentication();
  } catch (error) {
    authStatus.textContent = error.message;
  } finally {
    authSubmit.disabled = false;
  }
});

document.querySelector("#signOut").addEventListener("click", async () => {
  try {
    await cloud.signOut();
  } catch (error) {
    authStatus.textContent = `ออกจากระบบออนไลน์ไม่สำเร็จ แต่ล้าง session ในเครื่องแล้ว: ${error.message}`;
  }
  links = [];
  showAuth("ออกจากระบบแล้ว");
});

window.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    if (!backdrop.hidden) closeModal();
    if (!robloxSettingsBackdrop.hidden) closeRobloxSettings();
    if (!adminSystemBackdrop.hidden) adminSystemBackdrop.hidden = true;
  }
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s" && !backdrop.hidden) {
    event.preventDefault();
    form.requestSubmit();
  }
});

async function initialize() {
  if (!cloud.isConfigured()) {
    showAuth("ยังไม่ได้ตั้งค่า Supabase กรุณากรอก Project URL และ anon key ใน src/config.js");
    document.querySelector("#toggleAuthMode").hidden = true;
    authSubmit.disabled = true;
    return;
  }

  cloud.restoreSession();
  if (!cloud.getUser()) {
    showAuth();
    return;
  }

  try {
    await finishAuthentication();
  } catch (error) {
    if (error.message.toLowerCase().includes("banned")) await cloud.signOut();
    showAuth(error.message);
  }
}

initialize();

window.setInterval(async () => {
  if (!currentProfile) return;
  try {
    const profile = await cloud.profile();
    if (profile.banned) throw new Error("บัญชีนี้ถูกระงับการใช้งาน");
  } catch (error) {
    if (error.message.toLowerCase().includes("banned")) {
      await cloud.signOut();
      links = [];
      showAuth("บัญชีนี้ถูกระงับการใช้งาน");
    } else {
      formError.textContent = `ตรวจสอบสถานะบัญชีไม่สำเร็จ: ${error.message}`;
    }
  }
}, 60000);
