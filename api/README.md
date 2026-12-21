# WaypointGO API (PHP + MySQL)

The pages in `template/` talk to the `waypointgo` database through these PHP files.
**Setup and demo logins are in the main [README](../README.md).**

## Database settings

`_bootstrap.php` reads `api/config.local.php` if it exists, otherwise `api/config.sample.php`
(127.0.0.1:3306, database `waypointgo`, user `root`, empty password = Laragon's default).
To use a password, copy the sample to `config.local.php` and edit it; that file is in `.gitignore`.

## Files

| File | What it does |
|---|---|
| `_bootstrap.php` | Database connection (PDO, prepared statements), session, CSRF token, sign-in throttling, JSON helpers |
| `auth.php` | Customer `register`, `login`, `logout`, `me`, `csrf` |
| `catalog.php` | Public: `departures` (packages, dates, seats left) and `package` (one nation page's content) |
| `bookings.php` | Signed-in customer: `create`, `mine` (My Bookings), `pay`, `cancel`, `passengers` |
| `inquiries.php` | `create`: the "Ask a Question" form on the home page |
| `admin.php` | Admin: `login`, `logout`, `me`, `bookings`, `booking_confirm`, `booking_cancel`, `packages`, `package_save` (also the gallery), `package_status`, `package_delete`, `passengers`, `passenger_save`, `passenger_delete`, `account_save`, `activity`, `log` |

Every answer is JSON: `{ "ok": true, ... }` or `{ "ok": false, "error": "message" }`.
Every POST needs the `X-CSRF-Token` header; `script/api.js` adds it for you (use `WPGApi.get` / `WPGApi.post`).

## Rules the database enforces

- Booking, payment and cancel go through stored procedures in `database/waypointgo.sql`, so seat limits
  and the passenger limit (`trg_passengers_limit`) cannot be bypassed.
- A booking must be paid within 3 days, or by 23:59 the day before departure if that is sooner
  (`invoices.payment_due_at`). After that it shows as **expired**, its seats go back on sale, and the
  customer can no longer pay it.
- Seats are held by confirmed bookings and by pending bookings that are still before their deadline.
- `sp_pay_invoice(booking_id, by_staff)`: customers (`0`) cannot pay **Pay at Agency** bookings online, since staff
  confirm those. Staff (`1`) can also confirm a late payment before departure, if its seats are still free.
- Customers can cancel only before the departure date (`sp_cancel_booking`). Admins cannot cancel a trip that
  has already ended.
- A package or departure that has bookings cannot be deleted (make it inactive instead).
- A package's days and nights cannot change while an upcoming or ongoing trip has an open booking.
  Past departures are history and are never changed by the package editor.
- New departure dates (and changed ones) must be after today.
- Public forms are rate limited per IP address: 5 inquiries per 15 minutes, 5 sign-ups per hour.
  Sign-in: 5 wrong passwords per email in 15 minutes. The counters are files in PHP's temp folder.

## Admin Inquiries

Questions sent with the "Ask a Question" form are saved in `inquiries` and listed on the admin **Inquiries** page
(`admin.php?action=inquiries`). Each one is **new**, **replied** or **closed** (`inquiry_status`). Replies are written
in the admin's own email app (a `mailto:` link with the question quoted); the site does not send email itself.

## Admin Activity Log

Every admin action that changes something, plus sign-ins, sign-outs and failed sign-ins, writes one row
to `activity_logs` in the same request. The admin and time come from the server session; a page can only
add a description (`log: { title, detail, changes }`).

## Images

Image paths in the database are relative to the project root (e.g. `assets/liyue/spot-1.jpg`).
Photos uploaded in the admin package editor are saved to `assets/uploads/`, which is in `.gitignore`,
so they stay on the computer that uploaded them.

## Database changes

`database/waypointgo.sql` always has the full, current database. Each later change also gets a file in
`database/migrations/` so teammates can update without losing their data (see the main README).
If you change the database, update `waypointgo.sql` **and** add the next numbered migration.

## Not built yet

- "Forgot password" and social sign-in (Google / Facebook / Apple).
- Changing an existing booking ("Modify" opens a new booking form).
- An admin page for the "Ask a Question" messages (they are saved in `inquiries`).
- Booking rules and payment settings on the admin Settings page are kept in the browser only.
- Card number, expiry, CVC and PayPal number are never sent or stored (payment is simulated).
