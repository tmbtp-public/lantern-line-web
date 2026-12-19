// What the Keeper remembers about one visitor.
//
// The phone version keyed this by phone number. A browser has no number, so the
// key is the session cookie the server sets: a random, unguessable string that
// lives in one visitor's browser. The record holds only what the fiction needs
// and what the visitor chose to put on the page: a name, how many times they
// have come back, notes, debts, letters, and the last sheet they held up.
//
// One JSON file, written atomically (tmp + rename), so a crash mid-write cannot
// leave a truncated store behind.

import fs from "node:fs";
import path from "node:path";

const DATA_DIR = process.env.LANTERN_DATA_DIR || path.join(process.cwd(), "data");
const STORE = path.join(DATA_DIR, "sessions.json");

function load() {
  try {
    const raw = JSON.parse(fs.readFileSync(STORE, "utf8"));
    if (!raw || typeof raw !== "object" || !raw.sessions) return { sessions: {} };
    return raw;
  } catch {
    return { sessions: {} };
  }
}

function save(db) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = `${STORE}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, STORE);
}

function blank(id) {
  return {
    id,
    name: null,
    visits: 0,
    notes: [],
    debts: [],
    letters: [],
    sheet: null,
    firstSeen: new Date().toISOString(),
    lastSeen: null
  };
}

export function getSession(id) {
  if (!id) return null;
  return load().sessions[id] || null;
}

export function touchSession(id) {
  const db = load();
  const s = db.sessions[id] || blank(id);
  s.visits += 1;
  s.lastSeen = new Date().toISOString();
  db.sessions[id] = s;
  save(db);
  return s;
}

export function rememberVisitor(id, { name, note } = {}) {
  const db = load();
  const s = db.sessions[id] || blank(id);
  if (name) s.name = String(name).trim().slice(0, 60);
  if (note) s.notes = [...s.notes, String(note).trim().slice(0, 240)].slice(-12);
  s.lastSeen = new Date().toISOString();
  db.sessions[id] = s;
  save(db);
  return s;
}

export function setDebt(id, { what, dueDay } = {}) {
  const db = load();
  const s = db.sessions[id] || blank(id);
  const day = Number.isFinite(Number(dueDay)) ? Number(dueDay) : 9;
  s.debts = [
    ...s.debts,
    { what: String(what || "something taken").slice(0, 160), dueDay: day, at: new Date().toISOString(), settled: false }
  ].slice(-8);
  db.sessions[id] = s;
  save(db);
  return s.debts[s.debts.length - 1];
}

export function settleDebt(id, { what } = {}) {
  const db = load();
  const s = db.sessions[id];
  if (!s || !s.debts.length) return { settled: false, reason: "no debt in the ledger" };
  const open = [...s.debts].reverse().find((d) => !d.settled && (!what || d.what.toLowerCase().includes(String(what).toLowerCase())));
  if (!open) return { settled: false, reason: "no open debt matches" };
  open.settled = true;
  open.settledAt = new Date().toISOString();
  save(db);
  return { settled: true, debt: open };
}

export function logLetter(id, body) {
  const db = load();
  const s = db.sessions[id] || blank(id);
  const letter = { body: String(body).slice(0, 480), at: new Date().toISOString() };
  s.letters = [...s.letters, letter].slice(-10);
  db.sessions[id] = s;
  save(db);
  return letter;
}

export function setSheet(id, sheet) {
  const db = load();
  const s = db.sessions[id] || blank(id);
  s.sheet = sheet;
  db.sessions[id] = s;
  save(db);
  return sheet;
}

// The block the Keeper gets above the conversation. Short on purpose: it is the
// only place she learns anything about this visitor.
export function summaryFor(id) {
  const s = getSession(id);
  if (!s) return { known: false, text: "This visitor has not been here before. You do not know them." };
  const open = (s.debts || []).filter((d) => !d.settled);
  const lines = [
    `Visits before this one: ${Math.max(0, s.visits - 1)}.`,
    s.name ? `They gave their name as ${s.name}.` : "They have never given a name.",
    s.notes?.length ? `Things they told you: ${s.notes.slice(-4).join("; ")}.` : null,
    open.length ? `Debts still due: ${open.map((d) => `${d.what} (day ${d.dueDay})`).join("; ")}.` : null,
    s.letters?.length ? `Letters already written: ${s.letters.length}.` : null
  ].filter(Boolean);
  return { known: true, name: s.name, text: lines.join(" ") };
}

// What the page shows in its ledger panel: the same facts, shaped for display.
export function ledgerFor(id) {
  const s = getSession(id);
  if (!s) return { name: null, visits: 0, debts: [], letters: 0, sheet: null };
  return {
    name: s.name,
    visits: s.visits,
    debts: (s.debts || []).map((d) => ({ what: d.what, dueDay: d.dueDay, settled: Boolean(d.settled) })),
    letters: (s.letters || []).length,
    sheet: s.sheet || null
  };
}

export const _paths = { STORE, DATA_DIR };
