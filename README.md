# TableFlow: host stand for restaurant reservations and seating

*Demo restaurant: "Marigold Lounge" (made up)*

**One screen for the host: live floor, bookings, walk-ins, and a "Who's next?" helper that picks the right party for every free table. It never double-books.**

![Floor view](docs/screenshots/01-floor.png)

## The problem
Restaurants still juggle a paper book, the phone and the host's memory. The result is double bookings, empty tables at peak time, no-shows nobody tracks, and walk-in wait times that are guesses. See [docs/PROBLEM.md](docs/PROBLEM.md).

## Key features
| | Feature | What it does |
|---|---|---|
| 1 | **Smart booking** | Form checks every input. The server picks the **smallest free table that fits** for the whole 90-minute slot and says why. |
| AI | **Autopilot (hands-free floor)** | One switch and the system runs service by itself every few seconds: seats arriving bookings, gives each free table to the best walk-in, holds tables for upcoming bookings, releases no-shows (grace 10 min for guests with past no-shows, 25 min for VIPs, 15 otherwise) and marks reset tables ready. Every decision appears in the **AI log** with its reason, so the manager can audit it. |
| 3D | **Live 3D restaurant (unique)** | A real 3D model of the dining room (Three.js): tables, chairs, walls, windows, bar, plants. Seated guests appear in their chairs, lit candles on busy tables, colour glow = table status, pulsing ring = "Who's next". Drag to rotate, scroll to zoom, click a table for details. Works with the Service Forecast slider too. 2D plan is one click away. |
| ★ | **Guest booking page** (`/book`) | A separate, customer-facing page in a warm marigold style: pick guests, day and a live time slot (full times are crossed out), enter phone (regulars are welcomed back by guest memory), add an occasion, and get a booking ticket with a code. Guests can cancel from the ticket. Bookings appear live on the host screen. |
| 1c | **Booking replay + cancel** | After every booking, a short animated replay plays: the table is held, the guest walks from the entrance to their table, and the steps tick off (confirmed → held → arrives → walks → seated). One click cancels the booking and frees the table. |
| 1b | **Pick a table on the floor plan** | The New reservation form shows a mini floor plan for the chosen time: ★ Best table, green = free, grey = taken or too small (hover says why). Click to choose; the server re-checks the choice. |
| 2 | **No double-booking** | The overlap check and the insert run in one database transaction. If the slot is full, the host gets the 3 nearest free times as one-click chips. |
| 3 | **Live floor plan** | Tables show Free / Booked soon / Seated / Cleaning, using colour **plus** an icon and label. Tap a table to seat, clear or reset it. |
| 4 | **Today's bookings** | In time order, with Seat / No-show / Cancel. Late guests (15+ min) are flagged. |
| 5 | **Walk-in waitlist** | Gives an honest wait quote based on when fitting tables actually free up and who is ahead. The estimate updates live. |
| ★ | **Who's next?** | For every free table, suggests the best party to seat: bookings due first, then walk-ins ranked by wait time and seat fit, with a one-line reason. One click seats them. |
| ★ | **Service Forecast (unique)** | A time-travel slider above the floor plan. Drag or tap the busy-hours bar chart to see **the floor at any time tonight**: which tables will be taken, by whom, and when the rush peaks (e.g. "19:45 · 11 of 12 tables"). Hosts can plan walk-ins and spot the rush before it happens. |
| ★ | **Guest memory (unique)** | Recognises returning guests by phone number across past visits. **★ VIP · 6 visits** for regulars, **⚠ 2 no-shows** for risky bookings. Typing a known number in a new reservation auto-fills the name and shows "Welcome back" or a no-show warning. |
| ₹ | **Table bills** | After Timeline: a bill for every table from a made-up Indian menu — running bills for seated tables (grow as the meal goes on), paid bills for finished ones, GST 5% + service charge 10%, and tonight's total sales. |
| + | **Timeline** | Each table's bookings across the day, with a "now" line. Gaps and busy periods are visible at a glance. |

| Service Forecast (time travel) | Guest memory (no-show warning) | Clash blocked + alternatives |
|---|---|---|
| ![](docs/screenshots/06-forecast.png) | ![](docs/screenshots/07-guest-memory.png) | ![](docs/screenshots/02-clash-blocked.png) |

| Autopilot (decisions with reasons) | Live 3D restaurant | Pick a table on the floor plan |
|---|---|---|
| ![](docs/screenshots/10-autopilot.png) | ![](docs/screenshots/09-3d-floor.png) | ![](docs/screenshots/08-table-picker.png) |

## How to run
Needs Node 20+.
```bash
npm install      # installs root, server and client
npm run dev      # API on :4000, app on http://localhost:5173
```
The database (SQLite) is created and filled with **made-up** demo data on first start. The **Reset demo** button reloads a fresh evening, with times relative to now so the floor always looks live.

## Tech stack
- **Frontend:** React 19 + Vite + TypeScript + Tailwind CSS v4, lucide icons
- **Backend:** Node + Express 5 (TypeScript, run with tsx), zod input checks
- **Data:** SQLite via better-sqlite3 (one file, no setup)

```mermaid
flowchart LR
  UI[React host screen] -- REST JSON --> API[Express API]
  API --> Z[zod input checks]
  API --> E[Seating engine: best fit, overlap check, wait estimate, who's next]
  E --> DB[(SQLite)]
```

## API (short)
| Method | Path | Purpose |
|---|---|---|
| GET | `/api/state` | Everything the screen needs: tables, bookings, waitlist, suggestions, stats |
| POST | `/api/autopilot/tick` | Autopilot: decide and act once, returns each action with its reason |
| GET | `/api/guest?phone=` | Guest memory: visits, no-shows, VIP / risk flags |
| GET | `/api/availability` | Preview which table a party would get, or alternative times |
| POST | `/api/reservations` | Create a booking (409 + alternatives if full) |
| PATCH | `/api/reservations/:id` | Seat / no-show / cancel / complete |
| PATCH | `/api/tables/:id` | Mark cleaning / ready |
| POST | `/api/waitlist` · `/api/waitlist/:id/seat` | Add walk-in with quote · seat them |
| POST | `/api/reset` | Reload demo data |

## Demo
3-minute script: [docs/DEMO.md](docs/DEMO.md)

## What we'd build next
Guest self-booking page with SMS confirmations, joining tables for big groups, no-show history per phone number, deposits for peak slots, multiple restaurants with staff logins.

## AI usage
See [docs/AI-USAGE.md](docs/AI-USAGE.md) and every prompt in [prompts/PROMPTS.md](prompts/PROMPTS.md).
