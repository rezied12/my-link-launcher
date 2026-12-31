const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("launcher", {
  openLink: (url) => ipcRenderer.invoke("links:open", url),
  loadRobloxSettings: () => ipcRenderer.invoke("roblox:load-settings"),
  saveRobloxSettings: (settings) => ipcRenderer.invoke("roblox:save-settings", settings),
});
