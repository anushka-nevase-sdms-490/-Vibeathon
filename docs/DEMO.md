# 3-minute demo script

**Before you start:** `npm run dev`, open http://localhost:5173, click **Reset demo**.

| Time | Say | Do |
|---|---|---|
| 0:00–0:20 | "Friday 8 pm. The host has a paper book, a ringing phone and a queue at the door. Tables get double-booked, others sit empty, and walk-ins are told '15 minutes' as a guess." | Show the app. |
| 0:20–0:45 | "TableFlow puts the whole floor on one screen. Green is free, gold is booked soon, wine red is seated, grey is being cleaned, and every status also has an icon and label." | Point at the floor and the stats bar. |
| 0:45–1:25 | "A call comes in: 8 people at 6 pm." | **New reservation** → name, phone, 8, 18:00. The preview says it's **fully booked**: "No double-booking allowed." Click the **19:00** chip. The preview shows "M6 fits 8 exactly". **Confirm**. Show the toast. |
| 1:25–2:05 | "Here is the helper: **Who's next?** For every free table it picks the best party. Bookings due come first, then walk-ins by wait time and fit. A party of 2 goes to the 2-top, not the 4-top." | Point at the reasons. Click **Seat** on a walk-in. The table turns Seated. |
| 2:05–2:30 | "Table M1 just left." | Click **M1** → **Party left → clean** → **Mark ready**. M1 lights up with a new "Next" suggestion. |
| 2:30–2:45 | "Walk-in quotes are honest: they're based on when fitting tables actually free up." | Walk-ins tab → add a party of 6 → toast shows the quote. Try an empty form first to show the checks. |
| 2:45–3:00 | "And the manager's view: the timeline of the whole day." | Click **Timeline**. "One screen, no double bookings, faster seating. Built in 90 minutes with Claude Code." |
