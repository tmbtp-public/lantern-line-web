# Changelog

All dates are UTC. This project is the web edition of the Lantern Line; the telephone
version lives in its own repository and its own history.

## 1.0.0 — 2026-12-19

The first web release. Everything below was built after 18 December 2026, the opening of
the Nebius AI Builder submission period.

- **A browser product, not a phone line.** `server.js` serves a page and a small JSON API.
  A visit is keyed by an HttpOnly session cookie instead of a telephone number, so there is
  no number to buy, no carrier, and nothing to dial.
- **A vision model reads the player's character sheet.** `lib/model.js` sends the
  photograph to `nvidia/Nemotron-3.5-Super-VL` on Nebius Token Factory with a fixed schema;
  `lib/sheet.js` bounds the answer, reclassifies an illegible one, and refuses to let a
  malformed reading become a sheet. New tool: `consult_sheet`.
- **Inference moved to Nebius Token Factory.** One function, one OpenAI-compatible
  endpoint, configured by environment variable. The previous provider is not called.
- **The ledger and the debts are on the page.** `GET /api/session` and every turn return
  the visitor's record, so the debts, their due day and the reading of the sheet are
  visible and can be reread, instead of being spoken once and lost.
- **The letter is a card, not a text message.** `send_letter` now hands the letter to the
  page; the Twilio dependency is gone.
- **The unreadable photograph is a designed state.** Three outcomes are representable
  (`character_sheet`, `other`, `unreadable`) with the specific gaps named, and the prompt
  requires her to ask for the one thing that would fix it rather than invent a value.
- **An offline stand-in.** With no key the whole product runs, labelled as a stand-in, so
  the page, the routes and the tests never depend on a network or a credit.
