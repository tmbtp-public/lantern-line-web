# The Lantern Line — web edition

A browser line to the Keeper of the Lantern House, a character from the tabletop RPG
**Nine Days of Salt**. You talk to her in a page, and you can hold a photograph of your
character sheet up to the lamp: she reads it, and from then on she plays from it. The
dice, the town's ledger, the debts and the letter she writes are all real, and all of
them live on the server, not in the prose.

This is the web product. It is not a port of the telephone line: a phone call has no
page, no image, no ledger you can read, and no letter you can keep.

## What it does

- **The Keeper answers in character.** Dry, patient, a little tired. She never mentions
  dice, models or assistants.
- **She reads your sheet.** Photograph a character sheet, a character card or a page of
  the book. A vision model extracts the name, the marks, what the sheet says you carry
  and any obligations written on it, and she uses exactly that.
- **She says what she cannot read.** A blurred photo, a thumb over the marks, a page that
  is not a sheet at all: she names what defeated her and asks for the one thing that would
  fix it. She never fills a gap with a guess, and never steps out of the fiction to ask
  for a different file.
- **The game's own dice.** 2d6, the rule from the book: 6 or less and the sea takes
  something, 7 to 9 you get it at a price, 10 or more you get it clean. The tool rolls;
  the model only reads the result.
- **The ledger.** Your name, your visits, your open debts and the day they come due, on
  the page, kept between visits by a session cookie.
- **The letter.** When she promises to put something in writing, it appears as a card you
  can reread, not a line of dialogue that scrolls away.

## Run it

```bash
node --version   # 20 or newer
cp .env.example .env      # optional: fill in NEBIUS_API_KEY
npm start                 # http://localhost:8100
```

With no key the server runs an **offline stand-in**: the same routes, the same page, the
same tool calls, canned replies, and a label on the page saying so. Nothing is hidden: the
badge in the header reads `OFFLINE STAND-IN · NO KEY` whenever the model is not real.

### Configuration

| Variable | Default | What it does |
| --- | --- | --- |
| `NEBIUS_API_KEY` | empty | Token Factory key. Empty means the stand-in. |
| `NEBIUS_BASE_URL` | `https://api.tokenfactory.nebius.com/v1` | OpenAI-compatible endpoint. |
| `NEBIUS_MODEL` | `nvidia/Nemotron-3.5-Super-VL` | The model that both talks and reads photographs. |
| `PORT` | `8100` | HTTP port. |
| `LANTERN_DATA_DIR` | `./data` | Where per-visitor state is written. |
| `BASE_PATH` | empty | Serve the app under a path prefix, for hosts that give you a subdirectory instead of a domain. |

Everything the model sees is built in `lib/prompt.js`; every call to it goes through the
one function in `lib/model.js`. Changing provider is a base URL and a key.

## How a photograph becomes a character

1. The page downscales the photo to 1400px on the long edge and posts it as a data URL.
2. `lib/model.js` sends it to the model with a fixed schema (`SHEET_PROMPT`): `kind`
   (`character_sheet`, `other` or `unreadable`), a one-line description, `name`, `marks`,
   `items`, `debts`, and `unreadable_parts`.
3. `lib/sheet.js` bounds every field. A "sheet" with nothing legible on it is reclassified
   as `unreadable`; a malformed answer never becomes a sheet.
4. The reading is stored with the session, and the Keeper's next turn is generated with it
   in her state block, so her reaction is hers: the name and one concrete detail if she
   read it, the specific gap if she did not, and what the object actually is if it was
   never a sheet.

A sheet is a convenience, never a gate: you can play the whole visit without one.

## Deploying

It is a plain Node process: run `node server.js` behind any reverse proxy, or use a host
that runs Node directly (the public demo runs on alwaysdata as a Node.js site, at a path
prefix, with `BASE_PATH` set). State is one JSON file in `LANTERN_DATA_DIR`, so a host with
a persistent home directory needs no database.

## Layout

```
server.js          routes, the session cookie, the turn loop, the stand-in
lib/model.js       the only place a model is called (chat + photograph reading)
lib/prompt.js      who the Keeper is, and what she may never do
lib/tools.js       dice, ledger lookup, sheet lookup, memory, debts, letters
lib/sheet.js       the gate between a model's reading and the fiction
lib/memory.js      one small record per visitor, written atomically
data/lore.md       the town's ledger (content, shipped with the repo)
public/            the page: index.html, style.css, app.js
test/unit.js       dice, ledger, memory, sheet handling, prompt rules
test/http.js       an end-to-end pass over the real server
```

## Tests

```bash
npm test        # unit
npm run smoke   # starts nothing; drives the exported server end to end
```

## What is new since the telephone version

See `CHANGELOG.md`. In short: a browser product that did not exist, a vision model reading
the player's sheet, inference moved to Nebius Token Factory, the ledger and the debts made
visible on the page, and the letter delivered as a card instead of a text message.

## Licence

MIT. The game, the town and the Keeper are original work by TMBTP Studio.
