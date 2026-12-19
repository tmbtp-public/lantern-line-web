// The one place this project talks to a model.
//
// Nebius Token Factory speaks the OpenAI chat-completions dialect, so the whole
// model surface is one POST: messages in, text and tool calls out. Everything
// that decides *what* the Keeper says lives in prompt.js and tools.js; this file
// only knows how to ask, and it reads where to ask from the environment so the
// same code runs against the stand-in with no key at all.

const BASE_URL = (process.env.NEBIUS_BASE_URL || "https://api.tokenfactory.nebius.com/v1").replace(/\/+$/, "");
const MODEL = process.env.NEBIUS_MODEL || "nvidia/Nemotron-3.5-Super-VL";
const TIMEOUT_MS = Number(process.env.NEBIUS_TIMEOUT_MS || 60000);

export function hasKey() {
  return Boolean(process.env.NEBIUS_API_KEY);
}

export function modelName() {
  return MODEL;
}

export function endpoint() {
  return `${BASE_URL}/chat/completions`;
}

// One chat completion. Returns { content, toolCalls, usage } and throws with the
// provider's own words on failure, so a bad key or a wrong model name is a
// message on the page rather than a silent empty reply.
export async function chat({ messages, tools, temperature = 0.9, maxTokens = 400, jsonMode = false }) {
  if (!hasKey()) throw new Error("NEBIUS_API_KEY is not set");

  const body = { model: MODEL, messages, temperature, max_tokens: maxTokens };
  if (tools?.length) {
    body.tools = tools;
    body.tool_choice = "auto";
  }
  if (jsonMode) body.response_format = { type: "json_object" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(endpoint(), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.NEBIUS_API_KEY}`
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
  } catch (err) {
    clearTimeout(timer);
    throw new Error(err.name === "AbortError" ? "the model did not answer in time" : `could not reach the model: ${err.message}`);
  }
  clearTimeout(timer);

  if (!res.ok) {
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw new Error(`model returned ${res.status}: ${detail}`);
  }

  const data = await res.json();
  const message = data?.choices?.[0]?.message || {};
  return {
    content: typeof message.content === "string" ? message.content.trim() : "",
    toolCalls: Array.isArray(message.tool_calls) ? message.tool_calls : [],
    usage: data?.usage || null
  };
}

// A photo, read into a small object. The schema is fixed here rather than left
// to the model's imagination: the page, the ledger and the prompt all depend on
// these exact fields, and an unreadable photo must be representable, not an
// error and not a guess.
export const SHEET_PROMPT = `You are reading a photograph for a tabletop role-playing game.

Decide first what the photograph shows, then return ONE JSON object and nothing else.

If it shows a character sheet, a character record, a filled-in play sheet, a hand-written
character card, or a page of a game book with a character's marks on it, set "kind" to
"character_sheet" and fill what you can actually see.
If it shows something else (a receipt, a note, a map, a photo of a person, an object, a
screenshot, a blank page), set "kind" to "other" and say in "description" what it is.
If it is too dark, too blurred, too small, cropped, or otherwise unreadable, set "kind" to
"unreadable" and say in "description" what is wrong with it.

Never invent a value you cannot see. An empty field is better than a guessed one. If part
of the sheet is legible and part is not, set "kind" to "character_sheet", fill the legible
parts, and list the illegible ones in "unreadable_parts".

Return exactly this shape:
{
  "kind": "character_sheet" | "other" | "unreadable",
  "description": "one short sentence, what you are looking at",
  "name": "the character's name if written, else null",
  "marks": "wounds, marks or hit points as written, else null",
  "items": ["things listed as carried, as written"],
  "debts": ["anything written that looks like an obligation, a promise or a debt"],
  "unreadable_parts": ["which parts of the sheet you could not read, if any"]
}`;

// Returns the parsed object, or a safe "unreadable" object if the model answered
// with something that is not JSON. A malformed answer must never become a sheet.
export async function readSheet(imageDataUrl) {
  const out = await chat({
    messages: [
      { role: "system", content: SHEET_PROMPT },
      {
        role: "user",
        content: [
          { type: "text", text: "Here is the photograph. Read it and return the JSON object." },
          { type: "image_url", image_url: { url: imageDataUrl } }
        ]
      }
    ],
    temperature: 0.1,
    maxTokens: 500,
    jsonMode: true
  });
  return parseSheetJson(out.content);
}

export function parseSheetJson(text) {
  const raw = String(text || "").trim();
  const start = raw.indexOf("{");
  const end = raw.lastIndexOf("}");
  if (start === -1 || end <= start) return { kind: "unreadable", description: "the reading came back empty", unreadable_parts: [] };
  let obj;
  try {
    obj = JSON.parse(raw.slice(start, end + 1));
  } catch {
    return { kind: "unreadable", description: "the reading came back garbled", unreadable_parts: [] };
  }
  if (!obj || typeof obj !== "object") return { kind: "unreadable", description: "the reading came back empty", unreadable_parts: [] };
  return obj;
}
