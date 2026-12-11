# Master prompt — TableFlow (restaurant reservations & seating)

Copy everything below the line into an AI coding assistant to rebuild this app from scratch.

---

You are a senior full-stack engineer. Build **TableFlow**, a web app for the host stand of a busy restaurant, **Marigold Lounge, Koregaon Park, Pune** (made-up restaurant). Goal: improve table reservations and seating so the restaurant never double-books, seats guests faster, wastes fewer seats and loses less money to no-shows.

## Users
- **Host** at the front desk: takes bookings, seats walk-ins, manages the floor during service.
- **Manager**: wants to see the rush coming, trust automatic decisions, and see tonight's sales.

## Stack (one command to run)
- Frontend: React + Vite + TypeScript + Tailwind CSS, lucide-react icons, Three.js via @react-three/fiber + @react-three/drei for 3D.
- Backend: Node + Express (TypeScript, tsx), zod validation, SQLite via better-sqlite3.
- `npm run dev` from the root starts API (port 4000) and web (port 5173, proxies `/api`).
- Optional LLM: Groq API (`openai/gpt-oss-120b`), key only in a git-ignored `.env` as `GROQ_API_KEY`. **Always have a built-in fallback** so the app works with no key and no internet.
- Use **made-up sample data only**. Seed data relative to "now" so the demo always looks live. `POST /api/reset` reseeds.

## Data model
- `tables`: id, name (W1–W4 window, M1–M6 main, P1–P2 patio), capacity (2/4/6/8), zone, x/y position (% of a 1000×600 plan), status (free | seated | cleaning), seated_name, seated_size, seated_until.
- `reservations`: id, guest_name, phone, party_size, start_at (local `YYYY-MM-DDTHH:mm`), duration_min (90), table_id, status (booked | seated | completed | no_show | cancelled), notes.
- `waitlist`: id, guest_name, phone, party_size, added_at, quoted_min, status (waiting | seated | left).
- Seed: 12 tables, ~25 bookings tonight incl. a dinner rush around 7:30–8:30 PM, 3 walk-ins, one table being cleaned, and **past-day history** so some guests are VIPs (5+ visits, no no-shows) and some are risky (2+ no-shows).

## Core rules (server owns them)
1. **No double-booking.** A table is free for a slot only if no booked/seated reservation overlaps [start, start+90 min). Check and insert in **one SQLite transaction**.
2. **Best fit.** Pick the smallest free table that fits the party; say why ("fits 2 exactly — no seats wasted").
3. **Alternatives.** If nothing is free, return 409 with the nearest free times, snapped to 15-minute steps.
4. **Validation** on client (fast feedback) and server (zod): name 2–60 letters, valid phone, party 1–8, service hours 12 PM–10:30 PM, no past times. Field-level error messages.
5. **Honest walk-in quotes.** Wait estimate counts only earlier parties of similar size.
6. **Who's next.** For every free table pick the best party: due bookings first, then walk-ins scored by `waited×2 − wastedSeats×12`, assigned as global best pairs (a party of 2 must not take a 4-top while a 2-top is free).

## Features (build the thin full path first, then these)
1. **Floor plan (2D)**: architectural plan with window bay, main dining, patio, kitchen, bar, entrance. Tables coloured by status (free green, booked-soon amber, seated red, cleaning grey), chairs filled for seated guests, time-left bar, "★ Next: name" tag. Scales with the screen (container query units), fits one laptop screen.
2. **Live 3D restaurant**: real 3D model (Three.js): walls, glass windows, bar with stools, patio plants, tables and chairs, seated guests as figures, lit candle on busy tables, status glow under each table, pulsing ring on "Who's next" tables. Drag to rotate, scroll to zoom, click a table for details. Labels are plain DOM projected from 3D each frame (avoid one React root per label). 2D/3D toggle and a Full-screen button (Esc exits).
3. **New reservation** dialog: live availability preview while typing, alternative-time chips when full, and a **mini floor plan to pick a table** (★ Best, green free, grey taken with reason). Server re-checks a manually chosen table.
4. **Guest memory** (unique): match guests by the last 10 phone digits across past visits. Badges: **★ VIP · N visits**, **⚠ N no-shows**. Typing a known phone auto-fills the name and shows "Welcome back" or "call to confirm".
5. **Booking replay + cancel**: after each booking, an animated replay — table glows, a guest marker walks from the entrance to the table, steps tick off (confirmed → held → arrives → walks → seated). Buttons: Replay, Cancel booking (frees the table), Done.
6. **Service Forecast** (in the left sidebar): 15-minute bars of tables in use for the rest of the night (green/amber/red), peak time, slider to "time-travel" the floor (2D and 3D) to any time, "Back to live".
7. **Autopilot** (AI log tab): when on, every 8 s the server decides and acts by itself — seats bookings whose time has come, gives free tables to the best walk-in, holds tables for bookings due soon, releases no-shows with a guest-memory-aware grace period (10 min risky, 25 min VIP, 15 otherwise), marks cleaned tables ready. Every action is logged with a plain-English **Why**.
8. **AI shift briefing**: LLM reads tonight's bookings, guest memory and floor (JSON facts only) and returns 4–6 short action points (rush peak, call risky guests, greet VIPs, allergies/birthdays). Return JSON, never invent facts. Fallback: rule-based briefing.
9. **Timeline**: bars per table across 12 PM–12 AM with a "now" line.
10. **Table bills**: a bill per table from a made-up Indian menu in ₹ — running bills for seated tables (grow as the meal goes on), paid bills for finished ones, GST 5% + service charge 10%, totals for running, paid and tonight's sales.
11. **Reservations / Walk-ins / Next up** tabs in one right panel: seat, no-show, cancel, complete; add walk-ins with live wait quotes.
12. **KPI strip**: occupancy ring, covers, upcoming, walk-ins waiting, VIPs tonight.

## UX and quality bar
- Clean professional SaaS look: white panels, one teal accent, Inter font, calm spacing; one-screen dashboard on a laptop, panels scroll inside themselves.
- Indian 12-hour clock everywhere (6:30 PM), Indian number format for money.
- Empty, loading and error states; toasts for every action; keyboard and screen-reader labels; reduced-motion support.
- No crashes, 0 console errors. Verify every feature in a real browser after building it.

## API
`GET /api/state` · `GET /api/availability` · `GET /api/guest?phone=` · `POST /api/reservations` · `PATCH /api/reservations/:id` · `PATCH /api/tables/:id` · `POST /api/waitlist` · `POST /api/waitlist/:id/seat` · `PATCH /api/waitlist/:id` · `POST /api/autopilot/tick` · `GET /api/ai/briefing` · `POST /api/reset`

## Deliverables
README (features, screenshots, how to run, API, architecture diagram), a 3-minute demo script, and notes on how AI was used, what was checked and what was fixed. Never commit `.env` or API keys.
