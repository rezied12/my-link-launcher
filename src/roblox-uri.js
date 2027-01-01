function getRobloxLaunchUri(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }

  if (!["http:", "https:"].includes(url.protocol)) return null;
  if (url.hostname !== "roblox.com" && !url.hostname.endsWith(".roblox.com")) return null;

  const gamePath = url.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?games\/([1-9]\d{0,19})(?:\/|$)/i);
  const placeId = url.searchParams.get("placeId") || gamePath?.[1];
  if (!placeId || !/^[1-9]\d{0,19}$/.test(placeId)) {
    return { error: "ไม่พบ Place ID ในลิงก์ Roblox กรุณาใช้ลิงก์หน้าเกมที่มี /games/ID" };
  }

  return { uri: `roblox://experiences/start?placeId=${placeId}` };
}

module.exports = { getRobloxLaunchUri };
