# WaypointGO API (PHP + MySQL)

The pages in `template/` talk to the `waypointgo` database through these PHP files.

## Setup (Laragon)

1. Start Laragon (**Start All**).
2. Import the database (this drops and rebuilds `waypointgo`):
   ```
   mysql -uroot -p < database/waypointgo.sql
   ```
3. Copy `api/config.sample.php` to `api/config.local.php` and put your MySQL root password in `db_pass`.
   `config.local.php` is in `.gitignore`, so your password is never pushed.
4. Open the site through Laragon, **not** by double-clicking the HTML file:
   - Customer side: http://localhost/BSIT3-1-TRANCHE_2-3-HONORABLE_CODE/template/home.html
   - Admin side: http://localhost/BSIT3-1-TRANCHE_2-3-HONORABLE_CODE/template/admin-login.html

Demo accounts (from the seed data): `customer@waypointgo.test` / `Client@123` and `admin@waypointgo.test` / `Director@123`.

## Files

| File | What it does |
|---|---|
| `_bootstrap.php` | Database connection (PDO, prepared statements), session, JSON helpers |
| `auth.php` | Customer register / login / logout / current user |
| `catalog.php` | Packages, departure dates and seats left (public) |
| `bookings.php` | Signed-in customer: create booking, My Bookings, pay, cancel, passenger records |
| `inquiries.php` | "Ask a Question" form |
| `admin.php` | Admin login, dashboard KPIs, booking queue, departures CRUD, passengers |

Every answer is JSON: `{ "ok": true, ... }` or `{ "ok": false, "error": "message" }`.
Booking, payment and cancel go through the stored procedures in `database/waypointgo.sql`, so
seat limits and the passenger limit are enforced by the database.

## Notes

- Passwords are stored with `password_hash()`; card number, expiry, CVC and PayPal number are never sent or stored.
- The register form's "Username" is saved as `users.full_name` (the ERD has no username column).
- The admin activity log has no table in the ERD, so it is kept in the browser tab only.
- Social sign-in (Google / Facebook / Apple) and "Forgot password" are not built yet.
