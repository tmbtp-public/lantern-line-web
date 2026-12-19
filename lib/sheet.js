// A photographed sheet, turned into something the fiction can use.
//
// The vision model is asked for a fixed shape (see SHEET_PROMPT in model.js).
// This file is the gate between that shape and the rest of the program: it
// bounds every field, decides what counts as readable, and never lets a missing
// value become a guessed one.

const MAX_TEXT = 120;
const MAX_LIST = 12;

function clean(value) {
  if (value === null || value === undefined) return null;
  const text = String(value).replace(/\s+/g, " ").trim();
  return text ? text.slice(0, MAX_TEXT) : null;
}

function cleanList(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map(clean)
    .filter(Boolean)
    .slice(0, MAX_LIST);
}

export function normaliseSheet(raw) {
  const kind = ["character_sheet", "other", "unreadable"].includes(raw?.kind) ? raw.kind : "unreadable";
  const sheet = {
    kind,
    description: clean(raw?.description) || null,
    name: clean(raw?.name),
    marks: clean(raw?.marks),
    items: cleanList(raw?.items),
    debts: cleanList(raw?.debts),
    unreadableParts: cleanList(raw?.unreadable_parts),
    at: new Date().toISOString()
  };
  // A "sheet" with nothing legible on it is not a sheet we can play from. Keep
  // the reading honest: it becomes a partially read sheet, and the prompt tells
  // the Keeper to ask for the missing part rather than fill it in.
  if (sheet.kind === "character_sheet" && !sheet.name && !sheet.marks && !sheet.items.length && !sheet.debts.length) {
    sheet.kind = "unreadable";
    sheet.description = sheet.description || "nothing on it could be read";
  }
  return sheet;
}

// What the Keeper is told about the photograph. Deliberately blunt: the facts,
// the gaps, and nothing else. The wording of her reaction is her own.
export function sheetBlock(sheet) {
  if (!sheet) return "They have not shown you a sheet.";
  const lines = [`THE PHOTOGRAPH THEY HELD UP: ${sheet.description || "a page"}.`];
  if (sheet.kind === "character_sheet") {
    lines.push("It is a character sheet.");
    lines.push(sheet.name ? `The name written on it: ${sheet.name}.` : "No name is legible on it.");
    lines.push(sheet.marks ? `Marks or wounds written on it: ${sheet.marks}.` : "Nothing is written in the marks.");
    lines.push(sheet.items.length ? `Things it says they carry: ${sheet.items.join("; ")}.` : "It lists nothing carried.");
    lines.push(sheet.debts.length ? `Obligations written on it: ${sheet.debts.join("; ")}.` : "It records no obligations.");
    if (sheet.unreadableParts.length) lines.push(`Parts you could not read: ${sheet.unreadableParts.join("; ")}.`);
  } else if (sheet.kind === "other") {
    lines.push("It is not a character sheet.");
  } else {
    lines.push("You could not read it.");
    if (sheet.unreadableParts.length) lines.push(`What defeated you: ${sheet.unreadableParts.join("; ")}.`);
  }
  return lines.join(" ");
}

export function sheetSummary(sheet) {
  if (!sheet) return null;
  return {
    kind: sheet.kind,
    description: sheet.description,
    name: sheet.name,
    marks: sheet.marks,
    items: sheet.items,
    debts: sheet.debts,
    unreadableParts: sheet.unreadableParts
  };
}
