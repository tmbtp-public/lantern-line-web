# Devpost submission text (Nebius AI Builder Hackathon)

Paste-ready copy for the entry form. Keep the numbers honest and the Nebius usage explicit.

## Elevator pitch (one line)

A browser line to the Keeper of the Lantern House, a character from a tabletop RPG, who
reads a photographed character sheet with a vision model and plays from it.

## What it does

The Lantern Line is a small web product built around a single character. You open the page,
the Keeper of the Lantern House answers, and you talk to her the way you would talk at a
door: you ask about the drowned city, you try to force a door, you make a promise you cannot
pay.

She is not a chatbot in a costume. Three things make her a game master rather than a
narrator:

- **She reads your character sheet.** Photograph a hand-filled sheet, a character card or a
  page of the book, and a vision model turns it into a small structured record: name, marks,
  what the sheet says you carry, obligations written on it, and which parts it could not
  read. Her next answer uses that record, and the page shows you exactly what she read.
- **The dice are the game's, not the model's.** Every risky attempt is rolled by a tool,
  2d6, with the rule from the book: six or less and the sea takes something, seven to nine
  you get it at a price, ten or more you get it clean. The model reads the result; it cannot
  invent one.
- **What you owe is written down.** A bad roll, or a promise, becomes a debt in the ledger
  with the day it comes due, visible on the page, and still there when you come back.

When a photograph fails, she says so in character: which part defeated her and what would
fix it. That is a designed state, not an error.

## How we built it

- **Node.js, no framework, no dependencies.** A page, a small JSON API, and a session cookie
  standing in for a phone number.
- **Nebius Token Factory for every model call.** One function (`lib/model.js`) posts to the
  OpenAI-compatible endpoint with the model id and key from configuration. The same model
  both talks and reads photographs.
- **Tool calling for everything the fiction must not invent.** Dice, the town's ledger,
  what the Keeper remembers, debts, the letter, and a re-read of the sheet.
- **A schema, not prose, for the photograph.** The vision call returns a fixed object
  (`kind`, `description`, `name`, `marks`, `items`, `debts`, `unreadable_parts`); a bounded
  normaliser turns it into state and refuses to let a malformed answer become a sheet.
- **An offline stand-in** so the product, the page and the tests run with no key, no credit
  and no network. It is labelled on the page whenever it is in use.

## How it uses Nebius

- **Nebius Token Factory**, direct API calls, no third-party router: chat completions with
  tool calling for every turn, and a vision request for every photograph.
- **Model:** `nvidia/Nemotron-3.5-Super-VL`, a vision-language model, used for both the
  reading and the character's reasoning, so one model and one key cover the whole product.
- **Configuration:** `NEBIUS_BASE_URL` and `NEBIUS_MODEL` are environment variables; the key
  is never in the repository.
- **Hosting:** the app is a small Node process; the model is the Nebius part, and that is
  deliberate. The rules allow one Nebius product, and a demo that has to stay reachable
  through judging is better served by a cheap host than by a GPU that would run out.

### When the model is unavailable

If the key is missing or Token Factory does not answer, the app does not pretend: it falls
back to a small offline stand-in, says so in the header (`offline stand-in · no key`), and
every route, the page and the tests keep working. A judge who opens the URL on a bad day
sees that label, not a mock-up dressed up as a model.

## Partner track

**Best Use of NVIDIA — Nemotron 3.5 Super VL.** The model is not decoration here: the whole
premise is a game master who can look at the sheet in your hand. It is also the only reason
the failure case exists, and handling that failure well is part of the design.

## What is new

Everything in this repository was built after 18 December 2026, the opening of the
submission period: the web product, the vision reading, the ledger and debts on the page,
the letter as a card, and the move to Token Factory. `CHANGELOG.md` records it.

## Challenges

- **Making a model's uncertainty usable.** A vision model asked "what is on this sheet?"
  will happily invent a number. The fix was to ask for a schema with an explicit
  `unreadable_parts` list and to make "I could not read this" a first-class outcome that the
  character can act on.
- **Keeping the character in character while the machinery is visible.** The page shows what
  the model read; she never talks about models.
- **A demo that stays up.** No phone number, no carrier, no trial that expires mid-judging.

## What is next

More of the game's own rules as tools, so the Keeper can run a whole session rather than a
scene; a shared ledger so a table can play from one page; and the same reading applied to
hand-drawn maps.
