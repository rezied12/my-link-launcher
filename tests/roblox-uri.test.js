const test = require("node:test");
const assert = require("node:assert/strict");
const { getRobloxLaunchUri } = require("../src/roblox-uri");

test("converts a Roblox game URL into the requested Roblox URI", () => {
  assert.deepEqual(
    getRobloxLaunchUri("https://www.roblox.com/games/1818/example-game"),
    { uri: "roblox://experiences/start?placeId=1818" },
  );
});

test("reads a placeId query parameter from Roblox links", () => {
  assert.deepEqual(
    getRobloxLaunchUri("https://www.roblox.com/games/start?placeId=12345"),
    { uri: "roblox://experiences/start?placeId=12345" },
  );
});

test("extracts place IDs from localized Roblox game URLs", () => {
  assert.deepEqual(
    getRobloxLaunchUri("https://www.roblox.com/th/games/92899621547178/"),
    { uri: "roblox://experiences/start?placeId=92899621547178" },
  );
});

test("rejects Roblox URLs without a place ID", () => {
  assert.match(
    getRobloxLaunchUri("https://www.roblox.com/home").error,
    /ไม่พบ Place ID/,
  );
});

test("does not convert URLs from non-Roblox hosts", () => {
  assert.equal(getRobloxLaunchUri("https://roblox.com.attacker.example/games/1818"), null);
});
