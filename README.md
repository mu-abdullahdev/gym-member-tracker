# Gym Member Tracker

A small, no-build web app for a gym front desk: add members, pick a
membership plan, check members in each day, and see at a glance whose
membership is active, expiring soon, or expired. Search and filter the
member list, and edit any member — renew an expired membership by
moving its start date. It is laid out for phones as well as desktops,
with clear validation so bad details are caught before saving.
Plain HTML, CSS and JavaScript — open `index.html` in a
browser and it works. Members and attendance are saved in the browser (localStorage).

## Try the demo

Open `index.html` and click **Load demo data**. Eight sample members
appear — active, expiring within a week, and expired, across all four
plans — with three of them already checked in today, so every part of
the app has something to show. Sample members carry a **Demo** badge.
**Clear demo data** removes only the samples and their check-ins;
members you added yourself are never touched. Loading the demo again
replaces the samples instead of duplicating them.

## Features

- Add a member with name, phone, plan and start date
- Plans: Monthly (1 month), Quarterly (3), Half yearly (6), Yearly (12)
- Expiry date worked out automatically, with a live preview before saving
- Status badges: **Active**, **Expires in N days** (7 days or less), **Expired**,
  and **Starts <date>** for a membership that has not begun yet (check-in
  opens on its start date)
- Summary counts: total, active, expiring soon, expired, checked in today
- Daily attendance check-in — one check-in per member per day, with the
  check-in time; expired members are blocked until they renew
- Today's attendance list in time order, with Undo for a mistaken check-in
- Members listed soonest-expiring first; remove a member in one click
- Search members by name or phone, and filter by status — Active,
  Expiring in 7 days, Expired, Not started yet, or Checked in today — with a result count
- Edit any member (name, phone, plan, start date) with a live expiry
  preview; attendance history is kept when a member is edited or renewed
- Validation with inline errors: real names (no numbers), phone numbers
  of 7–15 digits, sensible start dates, and duplicate members blocked
- Mobile-friendly layout: full-width tap targets, stacked member actions,
  16px inputs so phones do not zoom in
- One-click demo data (8 sample members + today's check-ins) that loads
  and clears without touching your real members

## How to use

1. Open `index.html` (or click **Load demo data** first to look around).
2. Fill in the member's name, phone, plan and start date — the expiry
   preview updates as you choose.
3. Click **Add member**. The list and summary counts update immediately.
4. When a member arrives, click **Check in** next to their name — they
   appear under **Today's attendance** with the time.
5. Use the search box and status filter above the member list to find
   someone quickly, and **Edit** next to a member to fix their details
   or renew them.

## Week plan (Week 4)

- [x] Day 1 — Setup, README, add member form, member list
- [x] Day 2 — Membership plans, expiry dates, active/expired status
- [x] Day 3 — Attendance check-in, today's attendance
- [x] Day 4 — Search + filter members, edit member
- [x] Day 5 — UI polish, mobile responsive, validation
- [x] Day 6 — Demo data, final README
- [x] Day 7 — Final test, fix bugs, mark complete

Week 4 complete. The final test fixed three things: a membership starting
in the future could check in before it began, corrupt saved data (missing
or unsafe ids, impossible times like 99:99, duplicate same-day check-ins)
is now cleaned on load, and member names in any language are accepted,
not just A–Z.

## Project structure

- `index.html` — page layout
- `styles.css` — styling
- `app.js` — plans, expiry/status logic, member list, attendance,
  search/filter, editing, demo data, localStorage
