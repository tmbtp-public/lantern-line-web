# The demo video: script and shot list

Rules this has to satisfy (Nebius AI Builder Hackathon): under three minutes, public on
YouTube, footage of the project working, and **audio explaining how the project uses
Nebius AI Cloud and/or Nebius Token Factory**. Judges are not required to watch past three
minutes, so the Nebius usage has to be unmistakable in the first thirty seconds.

Two honesty conditions, both non-negotiable:

1. **No "offline stand-in · no key" badge in any frame.** That badge only appears when
   `NEBIUS_API_KEY` is empty. Record with the real key set, and check the header of the
   first frame before recording anything else.
2. **The first upload is a real sheet read by the real model**, with the "what she read"
   panel visible, so the audience sees the vision output rather than being told about it.

Target length 2:35. Four screens, in this order.

---

## 0:00 – 0:10 · Screen one: the page, and a sheet in hand

**On screen.** The page as a visitor first sees it: the Keeper's opening line, the composer,
the empty ledger. A real character sheet is in shot beside the phone or on the desk.

**Voice.** "This is the Keeper of the Lantern House, a character from a tabletop game,
answering in a browser. And this is her reading a player's character sheet."

**Why first.** A judge should see a character reading a photograph before they see a title.

## 0:10 – 0:45 · Screen two: the photograph goes in, and the panel fills

**On screen.** Tap "show your sheet", choose the photograph of the real sheet. The upload
lands, the Keeper answers, and the "WHAT SHE READ" panel fills in on the right: name, marks,
carried, obligations, and any unreadable parts. Zoom on the panel for two seconds.

**Voice.** "The photograph is read by Nemotron 3.5 Super VL on Nebius Token Factory. It comes
back as a fixed schema, not prose: name, marks, what the character carries, what they owe.
The game can use that. Her answer is built from it."

**On screen, lower third.** `Nebius Token Factory · nvidia/Nemotron-3.5-Super-VL`

## 0:45 – 1:15 · Screen three: the dice and the ledger

**On screen.** Type "I force the third door open". The dice chip appears with two dice, the
total and the outcome. If the roll is low, the debt appears in the ledger with its day.
Point at the ledger entry.

**Voice.** "The dice are not the model's. A tool rolls the game's own two dice, so the number
cannot be invented, and the debt it creates is written into the ledger, where it stays."

**Also say, once.** "Every call is one OpenAI-compatible request to Token Factory, with the
model id and the key in configuration. Changing provider is a base URL."

## 1:15 – 1:50 · Screen four: the photograph that fails

**On screen.** Upload a deliberately bad photograph: blurred, or a receipt, or a thumb over
the marks. She names what defeated her and asks for that one thing. The panel shows the
unreadable part.

**Voice.** "A vision model will be handed bad photographs, so the failure is designed. She
says which part she could not read and asks for that specific thing. She never fills a gap
with a guess, and she never steps out of character to complain about the file."

## 1:50 – 2:20 · Back to screen one: the letter

**On screen.** Ask her to put the promise in writing. The letter card appears. Scroll it
into view, then let the page rest.

**Voice.** "What she promises, she writes, and the letter stays on the page. The sheet, the
ledger, the debts and the letter are all real state, kept for this visitor."

## 2:20 – 2:35 · Close

**On screen.** The repository page, with the MIT licence visible in the About panel, then
the demo URL. No talking head needed.

**Voice.** "The Lantern Line, web edition. Open source, MIT, running on Nebius Token Factory.
Built for the Nebius AI Builder Hackathon."

---

## Recording checklist

- [ ] `NEBIUS_API_KEY` set; header shows `Nebius Token Factory`, never the stand-in badge.
- [ ] A real, hand-filled character sheet to photograph (not a screen, not a mock).
- [ ] A second, deliberately bad photograph ready for the failure beat.
- [ ] Browser at 1440×900, zoom 110%, no bookmarks bar, no other tabs visible.
- [ ] Fresh session (`Start again`) so the greeting is the first-time line.
- [ ] Audio recorded separately and laid over the capture; no music that is not ours.
- [ ] Final cut under 3:00, uploaded to YouTube as **public**, link copied into the entry.
- [ ] Watch the first thirty seconds back: Nebius named, panel visible, no badge.
