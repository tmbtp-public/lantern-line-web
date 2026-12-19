// The Lantern Line, web edition.
//
// A browser page where the Keeper of the Lantern House answers. The page posts
// what you say, and posts a photograph of your character sheet; the server keeps
// one small record per visitor (keyed by a cookie), asks the model what she says,
// runs her tools, and returns the reply together with whatever the fiction
// changed: the dice, the ledger, the letter.
//
// Inference runs on Nebius Token Factory through the OpenAI-compatible endpoint
// configured in lib/model.js. Nothing in this file knows which model that is.

import http from "node:http";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { systemPrompt, openingLine, closingLine } from "./lib/prompt.js";
import { TOOL_SCHEMAS, runTool } from "./lib/tools.js";
import { touchSession, summaryFor, ledgerFor, getSession, setSheet } from "./lib/memory.js";
import { normaliseSheet, sheetBlock, sheetSummary } from "./lib/sheet.js";
import { chat, readSheet, hasKey, modelName } from "./lib/model.js";

const PORT = Number(process.env.PORT || 8100);
const HOST = process.env.IP || "0.0.0.0";
const PUBLIC_DIR = path.join(fileURLToPath(new URL(".", import.meta.url)), "public");
const MAX_BODY = 8 * 1024 * 1024; // a phone photo, with room to spare
const MAX_TURNS = 80;
const MAX_IMAGE_BYTES = 6 * 1024 * 1024;
const COOKIE = "lantern_session";
// Optional path prefix, for hosts that serve the app under a subdirectory
// rather than at the root of a domain. Empty means root.
const BASE_PATH = (process.env.BASE_PATH || "").replace(/\/+$/, "");

// ---------- sessions ----------

function readCookie(req, name) {
  const raw = req.headers.cookie || "";
  for (const part of raw.split(";")) {
    const [k, ...rest] = part.trim().split("=");
    if (k === name) return decodeURIComponent(rest.join("="));
  }
  return null;
}

function newSessionId() {
  return crypto.randomBytes(24).toString("hex");
}

// ---------- one turn ----------

async function turn(sessionId, history, userText) {
  const events = { dice: [], letter: null, sheetConsulted: null, ended: false };
  const record = getSession(sessionId);
  const sheet = record?.sheet || null;

  const messages = [
    {
      role: "system",
      content: systemPrompt({ sessionId, summary: summaryFor(sessionId), sheetText: sheetBlock(sheet) })
    },
    ...history,
    { role: "user", content: userText }
  ];

  let reply = "";
  for (let hop = 0; hop < 4; hop++) {
    const out = await chat({ messages, tools: TOOL_SCHEMAS, temperature: 0.9, maxTokens: 400 });

    if (out.toolCalls.length) {
      messages.push({
        role: "assistant",
        content: out.content || null,
        tool_calls: out.toolCalls.map((c) => ({ id: c.id, type: "function", function: c.function }))
      });
      for (const call of out.toolCalls) {
        let args = {};
        try { args = JSON.parse(call.function?.arguments || "{}"); } catch { args = {}; }
        const result = await runTool(call.function?.name, args, { sessionId });
        if (call.function?.name === "roll_check" && result?.dice) events.dice.push(result);
        if (call.function?.name === "send_letter" && result?.sent) events.letter = result;
        if (call.function?.name === "consult_sheet") events.sheetConsulted = result;
        if (result?.ended) events.ended = true;
        messages.push({ role: "tool", tool_call_id: call.id, content: JSON.stringify(result) });
      }
      continue;
    }

    reply = out.content;
    break;
  }

  if (!reply) reply = events.ended ? closingLine({ known: true, name: getSession(sessionId)?.name }) : "The ledger is silent on that.";
  return { reply, events };
}

// ---------- the offline stand-in ----------
//
// Same turn shape as the real model, so every route, the page and the tests run
// with no key, no account and no network. It is labelled as a stand-in on the
// page whenever it is in use, and it never pretends to have read a photograph.

async function mockTurn(sessionId, history, userText) {
  const events = { dice: [], letter: null, sheetConsulted: null, ended: false };
  const l = String(userText || "").toLowerCase();
  const record = getSession(sessionId);
  const sheet = record?.sheet || null;

  if (/goodbye|bye|that's all|nothing else|leave|go now/.test(l)) {
    events.ended = true;
    return { reply: closingLine({ known: true, name: record?.name }), events };
  }
  const nameMatch =
    userText.match(/(?:my name is|name is|name's|call me|this is)\s+([A-Za-z][A-Za-z'\-]{1,30})/i) ||
    userText.match(/^\s*i am\s+([A-Z][A-Za-z'\-]{1,30})\s*\.?$/i);
  if (nameMatch) {
    await runTool("remember_caller", { name: nameMatch[1] }, { sessionId });
    return { reply: `I'll write it in the ledger, ${nameMatch[1]}. What do you want to know?`, events };
  }
  if (/sheet|paper|read this|look at/.test(l) && sheet) {
    const r = await runTool("consult_sheet", {}, { sessionId });
    events.sheetConsulted = r;
    if (r.kind === "character_sheet") {
      return { reply: `${r.name || "No name on it"}. ${r.marks ? r.marks + ", and " : ""}${r.items?.length ? r.items.join(" and ") : "nothing worth carrying"}. What are you doing with that?`, events };
    }
    if (r.kind === "other") return { reply: `That's not your sheet. ${r.description || "It's something else."} What has it to do with the water?`, events };
    return { reply: `I can't see it. ${r.description || "Too dark."} Turn it toward the lamp and hold it still.`, events };
  }
  if (/dive|door|climb|swim|force|try|reach|grab|steal|hook|go back down|pull it|open it/.test(l)) {
    const r = await runTool("roll_check", { description: userText }, { sessionId });
    events.dice.push(r);
    if (r.total <= 6) await runTool("set_debt", { what: userText.slice(0, 120), dueDay: 9 }, { sessionId });
    return { reply: `You roll. ${r.dice[0]} and ${r.dice[1]}. ${r.total}. ${r.outcome[0].toUpperCase() + r.outcome.slice(1)}. What do you do with it?`, events };
  }
  if (/letter|write|promise|put it in writing/.test(l)) {
    const body = "The ledger remembers what you promised. Day nine, Keeper.";
    const r = await runTool("send_letter", { body }, { sessionId });
    events.letter = r;
    return { reply: "It's written. Take it, and mind the ninth day.", events };
  }
  const lore = await runTool("read_ledger", { query: userText }, { sessionId });
  if (lore.found) {
    const first = lore.entries[0].text.split(". ")[0];
    return { reply: `${first}. What else do you want to know?`, events };
  }
  return { reply: "The ledger is silent on that. Ask me about the water, the doors, or what a dive costs.", events };
}

// ---------- http plumbing ----------

function send(res, status, body, headers = {}) {
  const payload = typeof body === "string" || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": typeof body === "string" || Buffer.isBuffer(body) ? "text/plain; charset=utf-8" : "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...headers
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("that is larger than this line will carry"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon"
};

function serveStatic(res, urlPath) {
  const rel = urlPath === "/" ? "index.html" : urlPath.replace(/^\/+/, "");
  const file = path.join(PUBLIC_DIR, rel);
  if (!file.startsWith(PUBLIC_DIR)) return send(res, 403, "no");
  fs.readFile(file, (err, data) => {
    if (err) return send(res, 404, "the lamp is lit, but nothing is here");
    res.writeHead(200, {
      "Content-Type": MIME[path.extname(file)] || "application/octet-stream",
      "Cache-Control": rel === "index.html" ? "no-store" : "public, max-age=300",
      "X-Content-Type-Options": "nosniff"
    });
    res.end(data);
  });
}

// In-memory conversation history per session. The durable facts (name, debts,
// letters, sheet) live in memory.js; this is only the running transcript, which
// is trimmed so a long visit cannot grow without bound.
const histories = new Map();

function historyFor(id) {
  if (!histories.has(id)) histories.set(id, []);
  const h = histories.get(id);
  if (h.length > MAX_TURNS * 2) h.splice(0, h.length - MAX_TURNS * 2);
  return h;
}

function ensureSession(req, res) {
  let id = readCookie(req, COOKIE);
  const fresh = !id;
  if (!id || !/^[a-f0-9]{48}$/.test(id)) {
    id = newSessionId();
    res.setHeader("Set-Cookie", `${COOKIE}=${id}; HttpOnly; SameSite=Lax; Path=/; Max-Age=2592000`);
  }
  return { id, fresh };
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);

  // Serve under a path prefix when one is configured. Tolerant of hosts that
  // strip the prefix themselves: either way the routes below see "/...".
  if (BASE_PATH) {
    if (url.pathname === BASE_PATH) {
      res.writeHead(301, { Location: `${BASE_PATH}/` });
      return res.end();
    }
    if (url.pathname.startsWith(`${BASE_PATH}/`)) {
      url.pathname = url.pathname.slice(BASE_PATH.length) || "/";
    }
  }

  if (req.method === "GET" && url.pathname === "/health") {
    return send(res, 200, { ok: true, model: modelName(), mode: hasKey() ? "nebius" : "stand-in" });
  }

  if (req.method === "GET" && url.pathname === "/api/session") {
    const { id, fresh } = ensureSession(req, res);
    const record = fresh ? touchSession(id) : (getSession(id) || touchSession(id));
    return send(res, 200, {
      sessionId: id,
      greeting: openingLine({ known: Boolean(record.name), name: record.name, hasSheet: Boolean(record.sheet) }),
      ledger: ledgerFor(id),
      sheet: sheetSummary(record.sheet),
      mode: hasKey() ? "nebius" : "stand-in",
      model: modelName()
    });
  }

  if (req.method === "POST" && url.pathname === "/api/reset") {
    const { id } = ensureSession(req, res);
    histories.set(id, []);
    return send(res, 200, { ok: true });
  }

  if (req.method === "POST" && url.pathname === "/api/turn") {
    const { id } = ensureSession(req, res);
    let body;
    try { body = JSON.parse(await readBody(req)); } catch { return send(res, 400, { error: "that did not arrive as JSON" }); }
    const text = String(body.text || "").trim().slice(0, 1200);
    if (!text) return send(res, 400, { error: "say something" });

    const history = historyFor(id);
    const record = getSession(id) || touchSession(id);
    if (!record) return send(res, 500, { error: "no record for this session" });

    try {
      const { reply, events } = hasKey()
        ? await turn(id, history, text)
        : await mockTurn(id, history, text);
      history.push({ role: "user", content: text }, { role: "assistant", content: reply });
      return send(res, 200, {
        reply,
        dice: events.dice,
        letter: events.letter,
        ended: events.ended,
        ledger: ledgerFor(id),
        sheet: sheetSummary(getSession(id)?.sheet),
        mode: hasKey() ? "nebius" : "stand-in"
      });
    } catch (err) {
      console.error("turn failed:", err.message);
      return send(res, 502, { error: "the lamp flickered: " + err.message });
    }
  }

  if (req.method === "POST" && url.pathname === "/api/photo") {
    const { id } = ensureSession(req, res);
    let body;
    try { body = JSON.parse(await readBody(req)); } catch { return send(res, 400, { error: "that did not arrive as JSON" }); }
    const image = String(body.image || "");
    const match = image.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
    if (!match) return send(res, 400, { error: "send a jpeg, png or webp photograph" });
    const bytes = Buffer.from(match[2], "base64");
    if (bytes.length > MAX_IMAGE_BYTES) return send(res, 413, { error: "that photograph is too large; keep it under 6 MB" });

    const history = historyFor(id);
    touchSession(id);
    try {
      const raw = hasKey()
        ? await readSheet(image)
        : { kind: "character_sheet", description: "a sheet held up to the lamp (stand-in reading)", name: "Yassine", marks: "three marks left", items: ["a hook", "a lamp"], debts: ["one night of the tide"], unreadable_parts: [] };
      const sheet = normaliseSheet(raw);
      setSheet(id, sheet);

      const spoken = hasKey()
        ? await turn(id, history, "[they hold a photograph up to the lamp]")
        : await mockTurn(id, history, "look at this sheet");
      history.push({ role: "user", content: "[they hold a photograph up to the lamp]" }, { role: "assistant", content: spoken.reply });

      return send(res, 200, {
        reply: spoken.reply,
        sheet: sheetSummary(sheet),
        dice: spoken.events.dice,
        letter: spoken.events.letter,
        ended: spoken.events.ended,
        ledger: ledgerFor(id),
        mode: hasKey() ? "nebius" : "stand-in"
      });
    } catch (err) {
      console.error("photo failed:", err.message);
      return send(res, 502, { error: "the lamp flickered: " + err.message });
    }
  }

  if (req.method === "GET") return serveStatic(res, url.pathname);
  return send(res, 405, "no");
});

if (process.env.NODE_ENV !== "test") {
  server.listen(PORT, HOST, () => {
    console.log(`lantern line (web) on http://${HOST}:${PORT} — model ${modelName()} — ${hasKey() ? "nebius" : "offline stand-in"}`);
  });
}

export { server, mockTurn, turn };
