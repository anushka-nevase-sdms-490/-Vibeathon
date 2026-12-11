# Problem understanding

## The problem in our own words
Many restaurants still run bookings from a paper book, a phone and the host's memory. Because of this:
- the same table gets booked twice
- no-shows leave tables empty at peak time
- walk-in guests are given wait times that are guesses
- tables sit empty because nobody can see at a glance which ones are free now, which are booked soon, and which are being cleared

We will build **TableFlow**, a web app for the host stand. It brings bookings, the live floor and the walk-in queue into one screen, and it picks the right table for each party.

## Users and their pain
| User | Goal | Pain today |
|---|---|---|
| **Host / front desk** (main user) | Seat every party fast, at the right table | Paper book, double bookings, guessing which table is free |
| **Manager** | Full tables, few no-shows | No view of how full tables are or who didn't show up |
| **Guest** | Book a table easily and not wait long | Has to phone; waits with no real estimate |

## Must-haves (max 5)
| # | Feature | It's done when... |
|---|---|---|
| M1 | **Make a booking** (name, phone, party size, date, time) | Form checks the inputs, saves the booking, and the system gives it a free table that fits. A clash is impossible. |
| M2 | **Live floor plan** | Each table shows its status (Free / Booked soon / Seated / Cleaning) with a colour **and** a label, and the host can change it with one click. |
| M3 | **Today's bookings list** | The host sees today's bookings in time order and can mark each one Seated, No-show or Cancelled. |
| M4 | **Walk-in waitlist** | The host adds a walk-in party and sees an estimated wait time. The party can be seated once a table is free. |
| M5 | **Smart table pick (no clashes)** | The system picks the smallest free table that fits the party for the whole time slot (default 90 min). It never double-books, and it says why it picked that table. |

## Standout feature
**"Who's next?" seating suggestions.** When a table becomes free, the app suggests the best party to seat there, choosing between upcoming bookings and walk-ins. It explains the pick in one line, e.g. "Party of 4, waiting 22 min, table fits exactly." This turns the floor from a record into a helper.

## Nice-to-haves (only if time is left)
- Timeline view showing each table's bookings across the evening
- Quick booking by typing a sentence (e.g. "4 people tomorrow 8pm, Ravi"), using Claude with a plain-rules fallback
- Today's stats: covers, no-show rate, table usage

## Assumptions
- One restaurant with about 12 tables of 2, 4, 6 and 8 seats, in zones (Window, Main, Patio).
- Every booking blocks its table for 90 minutes. Service runs 12:00–23:00.
- The host uses a laptop or tablet. There is no login (single-staff demo).
- All data is made up.

## Out of scope
Payments and deposits, SMS or email messages, more than one restaurant, staff logins and roles, joining tables together, POS link.
