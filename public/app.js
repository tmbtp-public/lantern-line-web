// The page. It holds no game state of its own: every turn goes to the server,
// and whatever comes back (the reply, the dice, the letter, the ledger, the
// reading of a photograph) is drawn from that answer.

const thread = document.getElementById("thread");
const form = document.getElementById("composer");
const input = document.getElementById("say");
const sendBtn = document.getElementById("send");
const photoInput = document.getElementById("photo");
const thinking = document.getElementById("thinking");
const modeEl = document.getElementById("mode");
const modelEl = document.getElementById("model-name");
const ledgerEls = {
  name: document.getElementById("l-name"),
  visits: document.getElementById("l-visits"),
  letters: document.getElementById("l-letters"),
  debts: document.getElementById("l-debts")
};
const sheetCard = document.getElementById("sheet-card");
const sheetDesc = document.getElementById("sheet-desc");
const sheetFacts = document.getElementById("sheet-facts");
const resetBtn = document.getElementById("reset");

let busy = false;

// ---------- drawing ----------

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function addKeeper(text) {
  const turn = el("div", "turn keeper");
  turn.append(el("span", "who", "The Keeper"), document.createTextNode(text));
  thread.append(turn);
  scroll();
}

function addYou(text) {
  const turn = el("div", "turn you", text);
  thread.append(turn);
  scroll();
}

function addNote(text) {
  thread.append(el("div", "turn note", text));
  scroll();
}

function addDice(roll) {
  const box = el("div", "dice");
  box.append(el("span", "die", String(roll.dice[0])), el("span", "die", String(roll.dice[1])));
  const mod = roll.modifier ? ` ${roll.modifier > 0 ? "+" : "−"}${Math.abs(roll.modifier)}` : "";
  box.append(el("span", "total", `= ${roll.total}${mod}`), el("span", "outcome", roll.outcome));
  thread.append(box);
  scroll();
}

function addLetter(letter) {
  const card = el("div", "letter");
  card.append(el("span", "stamp", "a letter, written and handed over"), document.createTextNode(letter.body));
  thread.append(card);
  scroll();
}

function scroll() {
  window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
}

function drawLedger(ledger) {
  if (!ledger) return;
  ledgerEls.name.textContent = ledger.name || "not given";
  ledgerEls.visits.textContent = String(ledger.visits ?? 1);
  ledgerEls.letters.textContent = String(ledger.letters ?? 0);
  ledgerEls.debts.replaceChildren();
  const open = (ledger.debts || []).filter((d) => !d.settled);
  if (!open.length) {
    ledgerEls.debts.append(el("li", "empty", "nothing against your name"));
  } else {
    for (const debt of open) {
      ledgerEls.debts.append(el("li", null, `${debt.what} — due day ${debt.dueDay}`));
    }
  }
  if (ledger.sheet) drawSheet(ledger.sheet);
}

function drawSheet(sheet) {
  if (!sheet) return;
  sheetCard.hidden = false;
  const label = sheet.kind === "character_sheet" ? "a character sheet" : sheet.kind === "other" ? "not a character sheet" : "unreadable";
  sheetDesc.textContent = `${label}${sheet.description ? " — " + sheet.description : ""}`;
  sheetFacts.replaceChildren();
  const rows = [
    ["Name", sheet.name],
    ["Marks", sheet.marks],
    ["Carries", sheet.items?.length ? sheet.items.join(", ") : null],
    ["Obligations", sheet.debts?.length ? sheet.debts.join(", ") : null]
  ];
  for (const [key, value] of rows) {
    if (!value) continue;
    sheetFacts.append(el("dt", null, key), el("dd", null, value));
  }
  if (sheet.unreadableParts?.length) {
    sheetFacts.append(el("dt", null, "Unread"), el("dd", "missing", sheet.unreadableParts.join(", ")));
  }
}

function setMode(mode, model) {
  if (model) modelEl.textContent = model;
  if (mode === "nebius") {
    modeEl.textContent = "Nebius Token Factory";
    modeEl.classList.remove("standin");
  } else {
    modeEl.textContent = "offline stand-in · no key";
    modeEl.classList.add("standin");
  }
}

function setBusy(value) {
  busy = value;
  sendBtn.disabled = value;
  thinking.hidden = !value;
}

// ---------- talking ----------

async function post(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({ error: "the reply did not arrive as JSON" }));
  if (!res.ok) throw new Error(data.error || `request failed (${res.status})`);
  return data;
}

function handleAnswer(data) {
  if (data.reply) addKeeper(data.reply);
  for (const roll of data.dice || []) addDice(roll);
  if (data.letter?.sent) addLetter(data.letter);
  if (data.sheet) drawSheet(data.sheet);
  drawLedger(data.ledger);
  if (data.mode) setMode(data.mode, data.model);
  if (data.ended) addNote("She sets the lamp down. Start again whenever you like.");
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const text = input.value.trim();
  if (!text || busy) return;
  input.value = "";
  input.style.height = "auto";
  addYou(text);
  setBusy(true);
  try {
    handleAnswer(await post("/api/turn", { text }));
  } catch (err) {
    addNote(err.message);
  } finally {
    setBusy(false);
    input.focus();
  }
});

input.addEventListener("input", () => {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 144) + "px";
});

input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    form.requestSubmit();
  }
});

// ---------- the photograph ----------

// Phone cameras produce 3 to 8 MB files. Downscale to something a vision model
// reads just as well and the server will accept, and keep the aspect ratio.
async function shrink(file) {
  const bitmap = await createImageBitmap(file);
  const max = 1400;
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85);
}

photoInput.addEventListener("change", async () => {
  const file = photoInput.files?.[0];
  photoInput.value = "";
  if (!file || busy) return;
  if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
    addNote("That is not a photograph the lamp can hold. Use a jpeg, png or webp.");
    return;
  }
  addYou(`[holds up ${file.name || "a photograph"}]`);
  setBusy(true);
  try {
    const image = await shrink(file);
    handleAnswer(await post("/api/photo", { image }));
  } catch (err) {
    addNote(err.message);
  } finally {
    setBusy(false);
  }
});

// ---------- starting ----------

resetBtn.addEventListener("click", async () => {
  await post("/api/reset", {});
  thread.replaceChildren();
  sheetCard.hidden = true;
  await start();
});

async function start() {
  try {
    const res = await fetch("/api/session");
    const data = await res.json();
    setMode(data.mode, data.model);
    drawLedger(data.ledger);
    addKeeper(data.greeting);
  } catch {
    addNote("The lamp is out. Reload the page.");
  }
}

start();
