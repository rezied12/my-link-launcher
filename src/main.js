const { app, BrowserWindow, dialog, ipcMain, shell } = require("electron");
const fs = require("fs");
const path = require("path");
const { autoUpdater } = require("electron-updater");
const { getRobloxLaunchUri } = require("./roblox-uri");

let mainWindow;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 720,
    minWidth: 760,
    minHeight: 560,
    backgroundColor: "#0b0d12",
    title: "MANKEAW LAUNCHER",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, "index.html"));
}

function robloxSettingsFilePath() {
  return path.join(app.getPath("userData"), "roblox-settings.json");
}

function getRobloxVersions() {
  if (process.platform !== "win32") return [];

  const versionsDir = path.join(process.env.LOCALAPPDATA || "", "Roblox", "Versions");
  if (!fs.existsSync(versionsDir)) return [];

  return fs.readdirSync(versionsDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(versionsDir, entry.name))
    .filter((entry) => fs.existsSync(path.join(entry, "RobloxPlayerBeta.exe")));
}

function getDefaultRobloxSettings() {
  return {
    fps: 60,
    graphics: 7,
    resolutionWidth: 1920,
    resolutionHeight: 1080,
    fullscreen: false,
  };
}

function readRobloxSettings() {
  try {
    return { ...getDefaultRobloxSettings(), ...JSON.parse(fs.readFileSync(robloxSettingsFilePath(), "utf8")) };
  } catch {
    return getDefaultRobloxSettings();
  }
}

ipcMain.handle("roblox:load-settings", () => ({
  settings: readRobloxSettings(),
  installed: getRobloxVersions().length > 0,
}));

ipcMain.handle("roblox:save-settings", (_event, input) => {
  const settings = {
    fps: Math.min(360, Math.max(30, Number(input.fps) || 60)),
    graphics: Math.min(10, Math.max(1, Number(input.graphics) || 7)),
    resolutionWidth: Math.min(7680, Math.max(640, Number(input.resolutionWidth) || 1920)),
    resolutionHeight: Math.min(4320, Math.max(480, Number(input.resolutionHeight) || 1080)),
    fullscreen: Boolean(input.fullscreen),
  };

  fs.mkdirSync(path.dirname(robloxSettingsFilePath()), { recursive: true });
  fs.writeFileSync(robloxSettingsFilePath(), JSON.stringify(settings, null, 2), "utf8");

  const versions = getRobloxVersions();
  for (const versionDir of versions) {
    const clientSettingsDir = path.join(versionDir, "ClientSettings");
    const settingsFile = path.join(clientSettingsDir, "ClientAppSettings.json");
    fs.mkdirSync(clientSettingsDir, { recursive: true });

    let existing = {};
    try {
      existing = JSON.parse(fs.readFileSync(settingsFile, "utf8"));
    } catch {}

    fs.writeFileSync(settingsFile, JSON.stringify({
      ...existing,
      DFIntTaskSchedulerTargetFps: settings.fps,
      FIntDebugForceGraphicsQualityLevel: settings.graphics,
    }, null, 2), "utf8");
  }

  return { ok: true, appliedVersions: versions.length };
});

ipcMain.handle("links:open", async (_event, url) => {
  let parsed;

  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, message: "ลิงก์ไม่ถูกต้อง" };
  }

  const robloxLaunch = getRobloxLaunchUri(parsed.toString());
  if (robloxLaunch?.error) return { ok: false, message: robloxLaunch.error };
  if (robloxLaunch?.uri) parsed = new URL(robloxLaunch.uri);

  if (!["http:", "https:", "steam:", "discord:", "minecraft:", "roblox:"].includes(parsed.protocol)) {
    return { ok: false, message: "ไม่รองรับโปรโตคอลนี้" };
  }

  try {
    await shell.openExternal(parsed.toString());
    return { ok: true };
  } catch (error) {
    return { ok: false, message: error.message };
  }
});

app.whenReady().then(() => {
  createWindow();

  if (app.isPackaged && process.platform === "win32") {
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;

    autoUpdater.on("update-downloaded", async () => {
      const { response } = await dialog.showMessageBox(mainWindow, {
        type: "info",
        buttons: ["ติดตั้งและเริ่มใหม่", "ภายหลัง"],
        defaultId: 0,
        cancelId: 1,
        title: "มีอัปเดตพร้อมติดตั้ง",
        message: "ดาวน์โหลดอัปเดต MANKEAW LAUNCHER เรียบร้อยแล้ว",
        detail: "เลือกติดตั้งทันที หรือปิดแอปภายหลังเพื่อให้อัปเดตติดตั้งอัตโนมัติ",
      });

      if (response === 0) autoUpdater.quitAndInstall();
    });

    autoUpdater.on("error", (error) => {
      console.error("Automatic update failed:", error);
    });

    autoUpdater.checkForUpdatesAndNotify().catch((error) => {
      console.error("Could not check for updates:", error);
    });
  }

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
