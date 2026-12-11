# Vibe-a-thon playbook (Stark, Fri 11 Dec 2026, 4:30 PM, 90 minutes)

You are a senior AI engineer helping a solo participant win. The problem is given at the start.
Everything is built fresh after the problem is given. No pre-built project code.

## Rules (must follow)
- Solo. Same problem and 90 minutes for everyone.
- No client data or company code in AI tools. Use made-up sample data only.
- Model: Opus at most. Fable is NOT allowed.
- Submit: code + prompts pushed to this repo. Prompts auto-save to `prompts/PROMPTS.md` (hook in `.claude/settings.json`).
- Push only when the user says so. Commit small and often locally.
- User likes short, plain English.

## Judging (50) and what earns each mark
| Area | Marks | How we earn it |
|---|---|---|
| Problem understanding | 8 | `docs/PROBLEM.md`: problem in own words, users, must-haves, assumptions, out of scope |
| Thinking and approach (tie-breaker 1) | 12 | `docs/APPROACH.md`: options weighed, chosen design, why, architecture diagram (mermaid), data model, trade-offs |
| Use of AI tools | 8 | Clear, staged prompts in `prompts/PROMPTS.md`; `docs/AI-USAGE.md` saying what AI did, what we checked, what we fixed |
| Working solution (tie-breaker 2) | 12 | Core flow works end to end, no crashes, seeded demo data, input checks, one-command start |
| Creativity and usability | 6 | Clean UI, empty/loading/error states, one "wow" feature that fits the problem |
| Presentation | 4 | README with 3-minute demo script, screenshots, how to run |

## Time plan (90 min)
- 0–10: Read problem. Write PROBLEM.md + APPROACH.md. Lock scope (must-have vs nice-to-have).
- 10–20: Scaffold. Data model + seed data. Commit.
- 20–60: Build core flow end to end first. Then must-haves. Commit after each working piece.
- 60–70: Wow feature + UI polish + error states.
- 70–80: Test the full demo path. Fix bugs. No new features after minute 75.
- 80–90: README, demo script, screenshots, AI-USAGE.md. Final push.

## Default stack (change only if the problem needs it)
- Frontend: React + Vite + TypeScript + Tailwind.
- Backend: Node + Express (TypeScript), or none if the app can be frontend-only.
- Data: SQLite (better-sqlite3) or a JSON file. MongoDB via Docker only if asked.
- AI feature (if useful): Claude API, model `claude-opus-5-5` or `claude-sonnet-5-5`, key from `.env` (never commit it). Always have a fallback if no key.
- One command to run: `npm run dev` from the root.

## MCP servers (in `.mcp.json`) and when to use them
- sequential-thinking: at the start, to break the problem down and pick the approach.
- context7: before writing code with any library, fetch its current docs.
- playwright: after each feature, open the app, click the main flow, check the console for errors; at the end take screenshots into `docs/screenshots/` for the README.
- shadcn: pick and add ready UI components (buttons, forms, tables, dialogs) for a clean, consistent UI.

## Skills (in `.claude/skills/`) — use in this order, don't let them fight
1. Design pick (once, minute ~10): `ui-ux-pro-max` search for the product type → choose style, palette, fonts. Then `frontend-design` for a distinctive look, not a template. Write the choice in `docs/APPROACH.md` and stick to it.
2. Building React: follow `react-best-practices` (Vercel). Skip Next.js-only rules if using Vite.
3. Bugs: `systematic-debugging` — find root cause before fixing. Skip its TDD step (no time).
4. Testing: `webapp-testing` (or the Playwright MCP) to click through the main flow and catch console errors.
5. Polish (minute 60–70): `impeccable` audit/polish on the main screens only. No full redesign.
6. Before saying "done" or pushing: `verification-before-completion` — run it and prove it works.
- figma (user scope): if a Figma design link is given, read it and build the UI to match.
- claude-artifacts / Claude Docs: optional one-page pitch or demo page for presentation.
- Mention these in `docs/AI-USAGE.md` (earns "Use of AI tools" marks).

## Working style
- Working demo beats many half features. Build the thinnest full path first.
- Use sub-agents in parallel for independent parts (e.g. backend API vs UI) only when clearly split.
- Verify by running the app, not by guessing. Report honestly what works.
- Keep a short "what's done / what's left" line in replies so the user always knows status.
