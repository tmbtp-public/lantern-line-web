// An end-to-end pass over the real server: the page, the session cookie, a
// spoken turn, a dice roll, and a photograph, all with no model key (the offline
// stand-in), so this test proves the plumbing rather than the writing.

import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "lantern-http-"));
process.env.LANTERN_DATA_DIR = TMP;
process.env.NODE_ENV = "test";
delete process.env.NEBIUS_API_KEY;

const { server } = await import("../server.js");

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
let cookie = "";

async function call(pathname, options = {}) {
  const res = await fetch(base + pathname, {
    ...options,
    headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}), ...(options.headers || {}) }
  });
  const setCookie = res.headers.get("set-cookie");
  if (setCookie) cookie = setCookie.split(";")[0];
  const type = res.headers.get("content-type") || "";
  return { status: res.status, body: type.includes("json") ? await res.json() : await res.text() };
}

// 1x1 png, so the photograph route can be exercised without a real sheet
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";

const health = await call("/health");
assert.equal(health.status, 200);
assert.equal(health.body.mode, "stand-in");

const page = await call("/");
assert.equal(page.status, 200);
assert.match(page.body, /The Lantern Line/);
assert.match(page.body, /Nebius Token Factory/);

const session = await call("/api/session");
assert.equal(session.status, 200);
assert.ok(cookie.startsWith("lantern_session="), "a session cookie was set");
assert.match(session.body.greeting, /lamp/i);

const named = await call("/api/turn", { method: "POST", body: JSON.stringify({ text: "My name is Yassine" }) });
assert.equal(named.status, 200);
assert.match(named.body.reply, /Yassine/);
assert.equal(named.body.ledger.name, "Yassine");

const dive = await call("/api/turn", { method: "POST", body: JSON.stringify({ text: "I force the third door open" }) });
assert.equal(dive.status, 200);
assert.equal(dive.body.dice.length, 1);
assert.ok(dive.body.dice[0].total >= 3 && dive.body.dice[0].total <= 14);

const photo = await call("/api/photo", { method: "POST", body: JSON.stringify({ image: PNG }) });
assert.equal(photo.status, 200);
assert.equal(photo.body.sheet.kind, "character_sheet");
assert.ok(photo.body.reply.length > 0);
assert.ok(photo.body.ledger.sheet, "the reading is kept in the ledger");

const letter = await call("/api/turn", { method: "POST", body: JSON.stringify({ text: "put it in writing for me" }) });
assert.equal(letter.status, 200);
assert.equal(letter.body.letter.sent, true);
assert.ok(letter.body.letter.body.length > 0);

const bad = await call("/api/photo", { method: "POST", body: JSON.stringify({ image: "not-a-photo" }) });
assert.equal(bad.status, 400);

server.close();
console.log("http smoke: page, session, turn, dice, photograph, letter, and a rejected upload all behaved");
