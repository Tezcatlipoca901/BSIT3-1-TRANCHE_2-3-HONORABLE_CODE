# WaypointGO

A Teyvat travel booking site: 7 nation packages, a customer side (browse, book, pay, My Bookings) and an
admin side (dashboard, bookings, packages, passengers, activity log). Static HTML/JS pages talk to a
PHP + MySQL backend in `api/`.

## Run it on your computer (Laragon)

You need [Laragon](https://laragon.org/) (it comes with PHP and MySQL). Do these steps once.

### 1. Put the project in Laragon's `www` folder

The folder must be `C:\laragon\www\BSIT3-1-TRANCHE_2-3-HONORABLE_CODE` (the site address uses this name).

```
cd C:\laragon\www
git clone https://github.com/Tezcatlipoca901/BSIT3-1-TRANCHE_2-3-HONORABLE_CODE.git
cd BSIT3-1-TRANCHE_2-3-HONORABLE_CODE
git checkout dev
```

Already cloned? Just get the latest: `git checkout dev` then `git pull`.

### 2. Start Laragon

Open Laragon and click **Start All**.

### 3. Create the database

In Laragon click **Terminal**, then run (press Enter at the password prompt if your MySQL root has no password,
which is Laragon's default):

```
cd C:\laragon\www\BSIT3-1-TRANCHE_2-3-HONORABLE_CODE
mysql -uroot -p < database/waypointgo.sql
```

This **deletes and rebuilds** the `waypointgo` database with the demo data, so run it again any time you want
a clean start. (Using HeidiSQL instead: Laragon > **Database** > File > **Run SQL file...** > `database/waypointgo.sql`.)

> Use Laragon's **Terminal**, not PowerShell: PowerShell does not understand the `<` in that command.

### 4. Only if your MySQL root user has a password

Copy `api/config.sample.php` to `api/config.local.php` and type your password in `'db_pass' => ''`.
`config.local.php` is ignored by git, so your password is never pushed. With Laragon's default (no password)
you can skip this step.

### 5. Open the site

Always open it through `http://localhost/...` (double-clicking the HTML file does not work):

| Side | Address |
|---|---|
| Customer | http://localhost/BSIT3-1-TRANCHE_2-3-HONORABLE_CODE/template/home.html |
| Admin | http://localhost/BSIT3-1-TRANCHE_2-3-HONORABLE_CODE/template/admin-login.html |

## Log in

Demo accounts created by `database/waypointgo.sql`:

| Who | Email | Password | Where to sign in |
|---|---|---|---|
| Customer (Lumine Traveler) | `customer@waypointgo.test` | `Client@123` | **Sign In** at the top of the home page |
| Admin (Katheryne) | `admin@waypointgo.test` | `Director@123` | The admin address above |

- Customers can also make their own account with **Register** in the sign-in pop-up.
- Admin accounts cannot be registered from the site; the admin above is the only one.
- The customer demo account already has 2 bookings (one waiting for payment, one paid).
- After 5 wrong passwords within 15 minutes you get "Too many failed sign-in attempts": wait up to 15 minutes and try again.
- Testing sign-ups or the question form? One computer can create 5 accounts per hour and send 5 questions per
  15 minutes. If you hit the limit, wait for that time to pass and try again.

## Pulled new changes? Update your database

When someone adds a file to `database/migrations/`, update your database in one of two ways:

- **Start fresh** (loses any bookings you made while testing): run step 3 again.
- **Keep your data:** in Laragon's Terminal, run each new migration once, in number order:

  ```
  mysql -uroot -p waypointgo < database/migrations/001_package_images.sql
  mysql -uroot -p waypointgo < database/migrations/002_payment_deadline.sql
  mysql -uroot -p waypointgo < database/migrations/003_activity_log.sql
  mysql -uroot -p waypointgo < database/migrations/004_booking_fixes.sql
  mysql -uroot -p waypointgo < database/migrations/005_inquiry_log.sql
  mysql -uroot -p waypointgo < database/migrations/006_gallery_images.sql
  ```

  If the photo gallery on a nation page is empty, you are missing `006`.

  All of them are safe to run again if you are not sure which ones you already ran. Always run them in
  number order: `004` replaces procedures that `002` created.

## Something not working?

| You see | Fix |
|---|---|
| "Cannot connect to the database..." | Laragon is not started, or your MySQL password is missing or wrong in `api/config.local.php` (step 4). |
| "Unknown database 'waypointgo'" or "Table ... doesn't exist" | Run step 3. |
| "Unknown column ..." after a `git pull` | Your database is older than the code: see **Pulled new changes?** above. |
| Tour packages have no pictures, or the editor says "Add a cover image" | Your database is older than the code: run step 3 again, or run migration `001` (it fills in the default pictures). |
| "Incorrect email or password." with the demo accounts | Your database may have old data: run step 3 again. Check you used the right page (admin vs customer). |
| The page opens but nothing loads | Make sure the address starts with `http://localhost/`. |
| 404 Not Found | The project folder is not named `BSIT3-1-TRANCHE_2-3-HONORABLE_CODE` or not inside `C:\laragon\www`. |

More about the backend (files, actions, rules): [api/README.md](api/README.md).

---

## Available Booking Dates

The starting departure dates in the demo data. Admins can change dates, seats and prices on the Tour Packages page, so the site itself (the database) is always the latest.

### Mondstadt - The City of Freedom Expedition
**Duration:** 3 Days / 2 Nights  
**Price:** ₱12,500 per pax

**Available Dates:**
- December 2026: 5-7, 12-14, 19-21, 26-28
- January 2027: 2-4, 9-11, 16-18, 23-25, 30-1
- February 2027: 6-8, 13-15, 20-22, 27-1

### Liyue - The Harbor of Stone and Commerce
**Duration:** 4 Days / 3 Nights  
**Price:** ₱15,000 per pax

**Available Dates:**
- December 2026: 4-7, 11-14, 18-21, 25-28
- January 2027: 1-4, 8-11, 15-18, 22-25, 29-1
- February 2027: 5-8, 12-15, 19-22, 26-1

### Inazuma - The Realm of Eternal Thunder
**Duration:** 4 Days / 3 Nights  
**Price:** ₱18,000 per pax

**Available Dates:**
- December 2026: 3-6, 10-13, 17-20, 24-27
- January 2027: 7-10, 14-17, 21-24, 28-31
- February 2027: 4-7, 11-14, 18-21, 25-28

### Sumeru - The City of Wisdom & Rainforest Retreat
**Duration:** 3 Days / 3 Nights  
**Price:** ₱14,000 per pax

**Available Dates:**
- December 2026: 6-8, 13-15, 20-22, 27-29
- January 2027: 3-5, 10-12, 17-19, 24-26, 31-2
- February 2027: 7-9, 14-16, 21-23, 28-2

### Natlan - The Land of Ash, Hot Springs, and Valor
**Duration:** 4 Days / 3 Nights  
**Price:** ₱16,500 per pax

**Available Dates:**
- December 2026: 5-8, 12-15, 19-22, 26-29
- January 2027: 2-5, 9-12, 16-19, 23-26, 30-2
- February 2027: 6-9, 13-16, 20-23, 27-2

### Fontaine - The Capital of Justice, Steam, and Aquanics
**Duration:** 5 Days / 4 Nights  
**Price:** ₱20,000 per pax

**Available Dates:**
- December 2026: 4-8, 11-15, 18-22, 25-29
- January 2027: 1-5, 8-12, 15-19, 22-26, 29-2
- February 2027: 5-9, 12-16, 19-23, 26-2

### Snezhnaya - The Eternal White Tundra
**Duration:** 5 Days / 4 Nights  
**Price:** ₱22,000 per pax

**Available Dates:**
- December 2026: 3-7, 10-14, 17-21, 24-28
- January 2027: 7-11, 14-18, 21-25, 28-1
- February 2027: 4-8, 11-15, 18-22, 25-1

---

**Note:** All dates are subject to availability. Bookings are confirmed on a first-come, first-served basis. For custom dates or special requests, please use the "Ask a Question" feature in the FAQs section.
