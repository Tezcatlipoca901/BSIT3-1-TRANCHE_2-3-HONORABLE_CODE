# Database Migrations

This folder contains SQL migration files to update the WaypointGO database schema.

## Running Migrations

### Option 1: Using MySQL Command Line
```bash
mysql -uroot -p waypointgo < database/migrations/006_gallery_images.sql
```

### Option 2: Using HeidiSQL (Laragon)
1. Open HeidiSQL
2. Connect to your database
3. Go to **File > Run SQL file...**
4. Select `database/migrations/006_gallery_images.sql`
5. Click **Execute**

### Option 3: Using phpMyAdmin
1. Open phpMyAdmin at http://localhost/phpmyadmin
2. Select the `waypointgo` database
3. Go to the **Import** tab
4. Choose file `database/migrations/006_gallery_images.sql`
5. Click **Go**

## Migration 006: Gallery Images

**What it does:**
- Creates a new `gallery_images` table to store scenic location photos for each tour package
- Adds 6 gallery images for each nation (Mondstadt, Liyue, Inazuma, Sumeru, Natlan, Fontaine, Snezhnaya)
- Removes hardcoded image paths from JavaScript
- Safe to run again: it only adds the photos that are missing, and fixes the wrong file names that the
  first version of this file added (21 photos pointed at files that do not exist)
- A fresh import of `database/waypointgo.sql` already includes this table and its photos

**Benefits:**
- Admins can add/remove/reorder gallery images through the admin panel (future feature)
- Gallery images are now stored in the database like other images (spots, delicacies, etc.)
- No need to edit code to change gallery images

**After running this migration:**
- Gallery images will load dynamically from the database
- API endpoint `catalog.php?action=package&nation=X` now includes a `gallery` array
- Each gallery item has: `image` (path), `caption` (optional description), `display_order` (sorting)

## Table Structure

```sql
CREATE TABLE gallery_images (
  gallery_image_id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  package_id       INT UNSIGNED NOT NULL,
  image_path       VARCHAR(255) NOT NULL,
  caption          VARCHAR(150) NULL,
  display_order    TINYINT UNSIGNED NOT NULL DEFAULT 0,
  -- Foreign key to tour_packages
);
```

## Future Admin Features

After running this migration, you can add admin features to:
- Add new gallery images
- Remove gallery images
- Reorder gallery images (change display_order)
- Edit captions
