// The Keeper's tools.
//
// Everything the fiction must not invent lives here: the dice, the ledger, what
// she remembers about this visitor, the debts, the letter. The model is told to
// call these and is never asked to produce a dice result or a debt in prose.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  getSession,
  rememberVisitor,
  setDebt as addDebt,
  settleDebt as settle,
  logLetter,
  summaryFor
} from "./memory.js";

// The ledger is content and ships with the repo. Only visitor state follows
// LANTERN_DATA_DIR, so a test can use a throwaway store without losing the world.
const REPO_DATA = path.join(fileURLToPath(new URL("..", import.meta.url)), "data");
const LORE = process.env.LANTERN_LORE_FILE || path.join(REPO_DATA, "lore.md");

// ---------- the ledger ----------

let ledgerCache = null;

const STOPWORDS = new Set(["the","and","what","does","did","say","says","about","that","this","for","with","you","your","are","was","were","how","who","why","when","where","can","could","will","would","have","has","had","from","they","them","its","but","not","all","any","get","got","tell","know","there","their","his","her","him","she","one","out","into","over","under","just","like","some","than","then","very","much","more","also","been","being","our","it's"]);

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }

function parseLedger() {
  if (ledgerCache) return ledgerCache;
  let raw = "";
  try { raw = fs.readFileSync(LORE, "utf8"); } catch { ledgerCache = []; return ledgerCache; }
  const entries = [];
  let current = null;
  for (const line of raw.split("\n")) {
    const head = line.match(/^###\s+(.+?)\s*$/);
    if (head) {
      current = { id: head[1].trim(), tags: [], text: "" };
      entries.push(current);
      continue;
    }
    if (!current) continue;
    const tags = line.match(/^tags:\s*(.+)$/i);
    if (tags) {
      current.tags = tags[1].split(",").map((t) => t.trim().toLowerCase()).filter(Boolean);
      continue;
    }
    if (line.startsWith("#")) continue;
    current.text += (current.text ? " " : "") + line.trim();
  }
  ledgerCache = entries.map((e) => ({ ...e, text: e.text.trim() }));
  return ledgerCache;
}

export function readLedger({ query = "", id } = {}) {
  const entries = parseLedger();
  if (!entries.length) return { found: false, note: "the ledger is silent" };
  if (id) {
    const hit = entries.find((e) => e.id === String(id).toLowerCase());
    return hit ? { found: true, entries: [hit] } : { found: false, note: "the ledger is silent" };
  }
  const words = String(query)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
  if (!words.length) return { found: false, note: "the ledger is silent", hint: "ask for something specific" };
  // Tags are matched exactly: someone saying "the third door" should reach the
  // door, not every entry whose prose happens to contain the word "the".
  const scored = entries
    .map((e) => {
      const tagHits = words.filter((w) => e.tags.includes(w)).length;
      const textHits = words.filter((w) => new RegExp(`\\b${escapeRe(w)}`).test(e.text.toLowerCase())).length;
      return { entry: e, score: tagHits * 3 + textHits };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || a.entry.id.localeCompare(b.entry.id));
  if (!scored.length) return { found: false, note: "the ledger is silent" };
  return { found: true, entries: scored.slice(0, 2).map((s) => ({ id: s.entry.id, text: s.entry.text })) };
}

// ---------- dice ----------

// The game's own rule, unchanged: 2d6, <=6 the sea takes something,
// 7-9 you get it at a price, 10+ you get it clean.
export function rollCheck({ description = "", modifier = 0 } = {}) {
  const a = 1 + Math.floor(Math.random() * 6);
  const b = 1 + Math.floor(Math.random() * 6);
  const mod = Math.max(-2, Math.min(2, Number(modifier) || 0));
  const total = a + b + mod;
  const outcome = total <= 6 ? "the sea takes something" : total <= 9 ? "you get it, at a price" : "you get it clean";
  return { dice: [a, b], modifier: mod, total, outcome, description: String(description || "").slice(0, 160) };
}

// ---------- visitor memory ----------

export function recallCaller({ sessionId }) {
  const summary = summaryFor(sessionId);
  const record = getSession(sessionId);
  return { ...summary, visits: record?.visits ?? 0, openDebts: (record?.debts || []).filter((d) => !d.settled).length };
}

export function rememberCaller({ sessionId, name, note }) {
  const s = rememberVisitor(sessionId, { name, note });
  return { saved: true, name: s.name, notes: s.notes.length };
}

export function setDebt({ sessionId, what, dueDay }) {
  const d = addDebt(sessionId, { what, dueDay });
  return { recorded: true, ...d };
}

export function settleDebt({ sessionId, what }) {
  return settle(sessionId, { what });
}

// ---------- the sheet ----------

export function consultSheet({ sessionId }) {
  const s = getSession(sessionId);
  if (!s?.sheet) return { hasSheet: false, note: "they have not shown you a sheet" };
  const sh = s.sheet;
  return {
    hasSheet: true,
    kind: sh.kind,
    description: sh.description,
    name: sh.name,
    marks: sh.marks,
    items: sh.items,
    debts: sh.debts,
    unreadableParts: sh.unreadableParts
  };
}

// ---------- the letter ----------

// On the phone line this posted a text message. Here the letter is handed to
// the page, which shows it as a card the visitor can keep and reread.
export function sendLetter({ sessionId, body }) {
  const text = String(body || "").slice(0, 480);
  if (!text) return { sent: false, reason: "nothing to post" };
  const letter = logLetter(sessionId, text);
  return { sent: true, delivered: "shown on the page", body: letter.body };
}

// ---------- what the model may call ----------

export const TOOL_SCHEMAS = [
  {
    type: "function",
    function: {
      name: "roll_check",
      description: "Roll the game's two dice for a risky attempt the visitor is making. Call once per attempt.",
      parameters: {
        type: "object",
        properties: {
          description: { type: "string", description: "the attempt, in a few words" },
          modifier: { type: "integer", description: "-2 to +2, only when the sheet or the fiction clearly helps or hinders" }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "read_ledger",
      description: "Look something up in the town's ledger before answering a question about the world, a place, a person, a crew or a thing.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "what they asked about, in their own words" },
          id: { type: "string", description: "an exact entry name, when you already know it" }
        }
      }
    }
  },
  {
    type: "function",
    function: {
      name: "consult_sheet",
      description: "Look again at the character sheet they photographed: the name, the marks, what it says they carry, the obligations written on it, and which parts you could not read.",
      parameters: { type: "object", properties: {} }
    }
  },
  {
    type: "function",
    function: {
      name: "recall_caller",
      description: "Check what you already know about this visitor: their name, past visits, open debts.",
      parameters: { type: "object", properties: {} }
    }
  },
  {
    type: "function",
    function: {
      name: "remember_caller",
      description: "Record the visitor's name, or something they told you that a person would remember.",
      parameters: { type: "object", properties: { name: { type: "string" }, note: { type: "string" } } }
    }
  },
  {
    type: "function",
    function: {
      name: "set_debt",
      description: "Write a debt into the ledger: something taken out of the water, or a promise the visitor cannot pay yet.",
      parameters: {
        type: "object",
        properties: { what: { type: "string" }, dueDay: { type: "integer", description: "which of the nine days it comes due, default 9" } },
        required: ["what"]
      }
    }
  },
  {
    type: "function",
    function: {
      name: "settle_debt",
      description: "Strike through a debt in the ledger once the visitor has paid it.",
      parameters: { type: "object", properties: { what: { type: "string", description: "words from the debt you are settling" } }, required: ["what"] }
    }
  },
  {
    type: "function",
    function: {
      name: "send_letter",
      description: "Write the letter you promised. It appears on the page as a card the visitor keeps.",
      parameters: { type: "object", properties: { body: { type: "string", description: "the words of the letter, under 320 characters" } }, required: ["body"] }
    }
  },
  {
    type: "function",
    function: {
      name: "end_conversation",
      description: "Set the lamp down and end the visit, when there is nothing left to say.",
      parameters: { type: "object", properties: { reason: { type: "string" } } }
    }
  }
];

export async function runTool(name, args = {}, ctx = {}) {
  const sessionId = ctx.sessionId;
  switch (name) {
    case "roll_check": return rollCheck(args);
    case "read_ledger": return readLedger(args);
    case "consult_sheet": return consultSheet({ sessionId });
    case "recall_caller": return recallCaller({ sessionId });
    case "remember_caller": return rememberCaller({ sessionId, name: args.name, note: args.note });
    case "set_debt": return setDebt({ sessionId, what: args.what, dueDay: args.dueDay });
    case "settle_debt": return settleDebt({ sessionId, what: args.what });
    case "send_letter": return sendLetter({ sessionId, body: args.body });
    case "end_conversation": return { ended: true, reason: String(args.reason || "the visit is finished") };
    default: return { error: `unknown tool ${name}` };
  }
}

export const _internals = { parseLedger, LORE };
