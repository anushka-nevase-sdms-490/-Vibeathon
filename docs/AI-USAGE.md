# How AI was used

**Tool:** Claude Code with Claude Opus 5.5 (no Fable). The planned stage prompts are in [prompts/MASTER_PROMPT.md](../prompts/MASTER_PROMPT.md), and a full rebuild prompt for the whole app is in [prompts/MASTER-PROMPT.md](../prompts/MASTER-PROMPT.md).

## What AI did, stage by stage
| Stage | AI did | Tools / skills |
|---|---|---|
| Understand | Turned the one-line problem into users, 5 testable must-haves, assumptions and scope ([PROBLEM.md](PROBLEM.md)) | Claude Code, `ui-ux-pro-max` skill loaded for design rules |
| Scaffold | Root + server + client set up so `npm run dev` starts everything; SQLite schema; made-up seed data with times relative to "now" | `context7` MCP to check the current Tailwind v4 + Vite setup before writing config |
| Build | Seating engine (best fit, overlap check in a transaction, wait estimate, "Who's next?"), Express API with zod checks, React UI | `react-best-practices` habits: memoised floor/timeline, one state fetch, no extra effects |
| Test | Clicked the real flows in a browser: booking, clash blocking, alternative-time chips, seat suggestion, party left → clean → ready, walk-in form errors and success, timeline. Read the console each time (0 errors, 0 warnings). Took the README screenshots. | `playwright` MCP |
| Docs | README, demo script, this file | Claude Code |

## What we checked, and what we fixed
AI output was not taken on trust. Each piece was run, and these problems were found and fixed:

1. **Wrong walk-in wait times.** The first estimate counted every waiting party as "ahead", including parties who arrived later or need a different table size. A party of 4 was quoted 30 min while a 4-top sat free. **Fix:** only count earlier parties of a similar size.
2. **Odd alternative times** (e.g. 19:18) when the requested time wasn't on a quarter hour. **Fix:** snap to 15-minute marks.
3. **Bad seat suggestion (found in browser testing).** When a 4-top freed up, the party of 2 was suggested there even though a 2-top was free. The first version matched table by table. **Fix:** score every table-and-party pair across the floor, then assign the best pairs first.
4. **TypeScript build error:** Vite's `erasableSyntaxOnly` setting rejects constructor parameter properties. Rewrote `ApiError` with plain fields.
5. **Layout on real laptop screens:** the user shared screenshots where the page was cut off or squeezed. The floor plan was rebuilt to scale with the screen (container units), the layout made to fit one screen, and the theme simplified to a clean, professional style.
6. **Pulse animation hid the status ring** on suggested tables. Moved the pulse to its own layer.
7. **UI fixes from screenshots:** the 2-seat tables wrapped "Booked soon" onto two lines, and the date field in the booking form was squashed. Resized both.

## Checks AI was asked to keep
- Server owns the rules: inputs are checked on the client (fast feedback) **and** on the server (zod).
- Booking clash check and insert run in one SQLite transaction.
- Only made-up data (names, phone numbers). No client data or company code.
- No API keys needed. The app has no AI dependency at runtime, so the demo can't break on a missing key.

## Honest notes
- An automatic content filter cut off two steps in the planning stage. Because of that, `docs/APPROACH.md` was written by the participant rather than generated.
