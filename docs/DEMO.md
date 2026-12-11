# TableFlow: 3-minute demo

> **One-line pitch:** *TableFlow turns a busy host stand into one calm screen. It never double-books, and it tells the host who to seat next.*

## Before you start (30 seconds of setup)
1. `npm run dev` → open **http://localhost:5173** in a full-screen browser (Chrome, F11).
2. Click **Reset demo evening** (bottom of the green sidebar). The floor now shows a live, made-up evening.
3. Close other tabs and turn on Do Not Disturb.

---

## The script

### 1. Hook: the problem (0:00 – 0:25)
> "It's Friday, 8 pm. The phone is ringing, four people are at the door, and the host has a paper book. Tables get **double-booked**, others sit **empty**, and walk-ins are told *'about 15 minutes'*, which is a guess. Every one of those moments costs the restaurant money and a guest."

**Do:** Nothing yet. Let the dashboard sit on screen.

### 2. The solution at a glance (0:25 – 0:50)
> "This is **TableFlow** at our demo restaurant, Marigold Lounge. One screen, live."

**Point at, left to right:**
- **Occupancy ring and stats:** "How full we are, covers tonight, upcoming bookings, who's waiting."
- **Dining room:** "This is the real room seen from above. **Filled chairs are guests sitting down.** The bar under seated tables shows how much of their time is used."
- **Legend:** "Green is free, amber is booked soon, red is seated, grey is being reset. Every status also has an icon and a label, so it never relies on colour alone."

### 3. Wow moment #1: no double-booking (0:50 – 1:30)
> "A call: a birthday, 8 people, 6 pm."

**Do:** **New reservation** → *Rhea Kapoor*, any phone, **8** guests, **18:00**, notes *Birthday dinner*.
> "Our only 8-seat table is already taken then. TableFlow **won't let us double-book**, and it doesn't just say no: it offers the nearest free times."

**Do:** Click **19:30** → the mini floor plan on the right lights up: **★ Best** table, green free tables, grey taken ones. (Optional: click another green table to choose it yourself, then **Use best** to go back.) The preview reads *"M6 fits 8 exactly — no seats wasted."* → **Confirm reservation**.
> "It picks the **smallest table that fits**, so a couple never takes the 8-top. The clash check runs inside a database transaction, so even two hosts booking at once can't collide."

### 4. Wow moment #2: "Who's next?" (1:30 – 2:15)
> "Now the bit hosts love. **Who's next?** looks at every free table and picks the best party for it. Bookings due come first, then walk-ins ranked by how long they've waited and how well they fit."

**Do:** Point at a reason line, e.g. *"Waiting 22 min · fits exactly"*. Click **Seat** on **Dev Malhotra**.
> "One click. The table turns red, the chairs fill, the waitlist shrinks."

**Do:** Click table **M1** on the floor → **Party left → reset table** → **Mark ready**.
> "When a table frees up, the next best party appears straight away, tagged right on the floor."

### 5. Unique feature: Service Forecast (2:15 – 2:35)
> "Most booking tools only show *now*. TableFlow can show the future."

**Do:** In the **Service forecast** strip above the room, tap the tallest **red bar** (the peak, e.g. 19:45), or drag the slider.
> "This is our floor at 7:45 tonight: 11 of 12 tables taken, and here's exactly who sits where. The host sees the rush coming, so they know a walk-in can take M6 now but not the window tables." → click **Back to live**.

### 5d. Autopilot — no human decisions (20 sec, strong close)
**Do:** Open the **AI log** tab (right panel) → **Turn on Autopilot**. Watch the floor and the log.
> "Now nobody touches anything. Autopilot seats the bookings that have arrived, gives every free table to the best walk-in, holds tables for bookings coming soon and releases no-shows — using guest memory: a guest with past no-shows gets only 10 minutes' grace, a VIP gets 25. And every decision has a 'Why', so the manager can trust it."

### 5c. 3D floor (5 sec, anytime)
**Do:** Open on the **3D** view and click **Full screen**. Drag to spin the room, scroll to zoom, then click a table.
> "This is the restaurant live, in 3D. Red chairs with people are seated guests, a lit candle means the table is busy, the glow is the table's status, and the pulsing ring is where the next party should go. Drag the forecast slider and the 3D room fills up for 8 PM."

### 5a. Unique feature: Guest memory (included in the 2:15 – 2:35 slot if quick, otherwise swap it in for 5b)
**Do:** **New reservation** → type phone **+91 98200 88888**.
> "TableFlow remembers guests. The name fills itself in, and it warns me that Rohan has **2 past no-shows**, so I'll call to confirm. Regulars get a gold **VIP** badge, like Priya with 6 visits, so we greet them by name."

### 5b. Honest walk-in quotes (optional, if time allows)
**Do:** **Walk-ins** tab → click **Add to waitlist** with empty fields (errors appear under each field) → fill *Kiran*, phone, **6** guests → **Add**.
> "Inputs are checked in the browser and on the server. And the quote is **real**: it's worked out from when a fitting table actually frees up and who is ahead in the queue."

### 6. Manager view and close (2:35 – 3:00)
**Do:** Sidebar → **Timeline**.
> "For the manager: every table across the whole day, with a live *now* line. Gaps and pressure points are visible at a glance."

> "**TableFlow:** no double bookings, the right table every time, a forecast of the rush before it happens, guest memory for VIPs and no-shows, and one screen for the whole room. Built solo in 90 minutes with Claude Code: planned, built, browser-tested and documented. Thank you."

---

## If a judge asks…
| Question | Answer |
|---|---|
| *How do you stop double-booking?* | The server owns the rule. The overlap check (`start < otherEnd && end > otherStart`) and the insert run in **one SQLite transaction**. The browser can't bypass it. |
| *How is the table chosen?* | Smallest table with enough seats that's free for the whole 90-minute slot. Ties go to the lowest table number. The reason is shown to the host. |
| *How does "Who's next?" decide?* | Bookings due within 15 minutes get their own table first. For walk-ins, it scores every free-table/party pair (longer wait = higher, empty seats = lower) and assigns the best pairs first, so a party of 2 gets the 2-top. |
| *Why no AI model in the app?* | The core is a rules problem that needs exact, explainable answers. AI was used to **build** it (see `docs/AI-USAGE.md`). No API key means the demo can't fail. |
| *What's next?* | Guest self-booking with SMS confirmation, joining tables for big groups, no-show history by phone number, deposits for peak slots. |
| *How does guest memory work?* | Past reservations are matched by the last 10 digits of the phone number. 5+ visits and no no-shows = VIP. 2+ no-shows = risk. It's all computed on the server from the reservation history. |
| *Real data?* | No. All names and numbers are made up, per the rules. |

## Backup plan
- **Something looks off:** click **Reset demo evening**. You get a fresh evening in one second.
- **Server not running:** the app shows a clear "Can't load the floor" screen with **Try again**. Restart with `npm run dev`.
- **No internet:** everything runs locally. Only the Google Fonts need internet, and they fall back to system fonts.
