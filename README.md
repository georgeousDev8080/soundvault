# 🎵 SoundVault — Personal Music Streaming App

A self-hosted personal music streaming app that runs entirely in the browser. Upload your music, play it from any device, and share access with friends — each user has their own private library.

**Stack:** Pure HTML/CSS/JavaScript · Supabase (auth + storage + database) · GitHub Pages (hosting)

**100% Free** — Supabase's free tier gives you 500MB database + 1GB file storage + unlimited auth users. No credit card required for the free plan.

---

## Features

- 🔐 **User accounts** — each user's library is completely private
- 🎵 **Upload songs** — MP3, WAV, FLAC, AAC, OGG, M4A supported
- 🖼️ **Cover art** — upload album artwork per song
- 🎛️ **Full player** — play, pause, next, previous, shuffle, repeat
- 🔍 **Search & sort** — search by title/artist, sort multiple ways
- ⌨️ **Keyboard shortcuts** — Space, Alt+Arrow, etc.
- 📱 **Mobile-ready** — works on phone and tablet browsers
- 🗑️ **Delete songs** — removes from both library and storage

---

## Setup — Part 1: Supabase (Backend)

### Step 1: Create a Supabase account

1. Go to **https://supabase.com**
2. Click **"Start your project"** (top right)
3. Sign up with GitHub, Google, or email
4. You'll land on the Supabase dashboard

---

### Step 2: Create a new project

1. Click the green **"New project"** button
2. Fill in:
   - **Name:** `soundvault` (or anything you like)
   - **Database Password:** choose a strong password (save it somewhere)
   - **Region:** pick the one closest to you (e.g. "West EU", "East US")
3. Click **"Create new project"**
4. ⏳ Wait about 1–2 minutes for the project to finish setting up

---

### Step 3: Create the songs database table

1. In the left sidebar, click **"Table Editor"** (grid icon)
2. Click **"New table"**
3. Fill in the table details:
   - **Name:** `songs`
   - Turn **OFF** "Enable Row Level Security (RLS)" for now — we'll set it properly next
4. Add the following columns (click **"Add column"** for each):

| Column Name  | Type        | Default Value           | Notes                    |
|-------------|-------------|-------------------------|--------------------------|
| `id`         | `uuid`      | `gen_random_uuid()`     | (already there as PK)    |
| `user_id`    | `uuid`      |                         | Required, no default     |
| `title`      | `text`      |                         | Required                 |
| `artist`     | `text`      |                         | Nullable (uncheck "NOT NULL") |
| `file_path`  | `text`      |                         | Required                 |
| `cover_url`  | `text`      |                         | Nullable                 |
| `duration`   | `int4`      |                         | Nullable                 |
| `created_at` | `timestamptz` | `now()`               | Required                 |

5. Click **"Save"** to create the table

---

### Step 4: Set up Row Level Security (RLS)

This makes sure users can only see their own songs.

1. In the left sidebar, click **"Authentication"**, then **"Policies"**
2. Find the `songs` table and click **"Enable RLS"**
3. Click **"New Policy"** → choose **"Create a policy from scratch"**
4. Create the following policy:
   - **Policy name:** `Users can manage their own songs`
   - **Allowed operation:** `ALL`
   - **Target roles:** `authenticated`
   - **USING expression:**
     ```sql
     auth.uid() = user_id
     ```
   - **WITH CHECK expression:**
     ```sql
     auth.uid() = user_id
     ```
5. Click **"Review"** then **"Save policy"**

---

### Step 5: Create Storage buckets

#### Audio bucket

1. In the left sidebar, click **"Storage"** (bucket icon)
2. Click **"New bucket"**
3. Settings:
   - **Name:** `audio`
   - **Public bucket:** ❌ OFF (private — we use signed URLs)
4. Click **"Create bucket"**

#### Covers bucket

1. Click **"New bucket"** again
2. Settings:
   - **Name:** `covers`
   - **Public bucket:** ✅ ON (covers are public images, safe to expose)
3. Click **"Create bucket"**

---

### Step 6: Set Storage policies

#### For the `audio` bucket (private):

1. Click on the **`audio`** bucket in the sidebar
2. Click **"Policies"** tab at the top
3. Click **"New policy"** → **"Create a policy from scratch"**
4. Create this policy:
   - **Policy name:** `Users can manage own audio files`
   - **Allowed operation:** `ALL`
   - **Target roles:** `authenticated`
   - **USING expression:**
     ```sql
     (storage.foldername(name))[1] = auth.uid()::text
     ```
   - **WITH CHECK expression:**
     ```sql
     (storage.foldername(name))[1] = auth.uid()::text
     ```
5. Click **"Review"** then **"Save policy"**

#### For the `covers` bucket (public):

1. Click on the **`covers`** bucket in the sidebar
2. Click **"Policies"** tab
3. Click **"New policy"** → **"Create a policy from scratch"**
4. Create **two** policies:

**Policy 1 — Public read:**
- **Policy name:** `Public read covers`
- **Allowed operation:** `SELECT`
- **Target roles:** Leave empty (public)
- **USING expression:** `true`
- Save

**Policy 2 — Auth upload:**
- **Policy name:** `Authenticated users can upload covers`
- **Allowed operation:** `INSERT`
- **Target roles:** `authenticated`
- **WITH CHECK expression:**
  ```sql
  (storage.foldername(name))[1] = auth.uid()::text
  ```
- Save

**Policy 3 — Auth delete own covers:**
- **Policy name:** `Authenticated users can delete own covers`
- **Allowed operation:** `DELETE`
- **Target roles:** `authenticated`
- **USING expression:**
  ```sql
  (storage.foldername(name))[1] = auth.uid()::text
  ```
- Save

---

### Step 7: Get your API keys

1. In the left sidebar, click **"Project Settings"** (gear icon at the bottom)
2. Click **"API"** in the sub-menu
3. You'll see two important values — copy both:
   - **Project URL** — looks like `https://xxxxxxxxxxx.supabase.co`
   - **anon public** key — a long string starting with `eyJ...`

---

## Setup — Part 2: The App

### Step 8: Configure your keys

1. Open the file **`config.js`** in a text editor
2. Replace the placeholder values:

```javascript
const SUPABASE_URL = 'https://YOUR_PROJECT_ID.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...';
```

> ⚠️ The anon key is **safe to commit** to a public GitHub repo — it's designed to be public. Security is handled by the RLS policies you set up above.

---

## Setup — Part 3: GitHub Pages (Hosting)

### Step 9: Create a GitHub repository

1. Go to **https://github.com** and sign in (or create an account)
2. Click the **"+"** icon in the top-right → **"New repository"**
3. Settings:
   - **Repository name:** `soundvault` (or any name)
   - **Visibility:** Public *(required for free GitHub Pages)*
   - Leave everything else at defaults
4. Click **"Create repository"**

---

### Step 10: Upload your files to GitHub

**Option A — GitHub web interface (easiest, no coding):**

1. On your new repository page, click **"uploading an existing file"** link
2. Drag and drop ALL four files at once:
   - `index.html`
   - `styles.css`
   - `app.js`
   - `config.js`
3. Scroll down, write a commit message like `"Initial upload"`
4. Click **"Commit changes"**

**Option B — Git command line:**

```bash
git clone https://github.com/YOUR_USERNAME/soundvault.git
cd soundvault
# Copy all 4 files into this folder
git add .
git commit -m "Initial upload"
git push origin main
```

---

### Step 11: Enable GitHub Pages

1. On your repository page, click **"Settings"** tab (top menu)
2. In the left sidebar, click **"Pages"**
3. Under **"Source"**, select:
   - **Deploy from a branch**
   - Branch: **`main`**
   - Folder: **`/ (root)`**
4. Click **"Save"**
5. ⏳ Wait 1–2 minutes, then refresh the page
6. You'll see a green banner with your URL: **`https://YOUR_USERNAME.github.io/soundvault/`**

---

### Step 12: Test your app

1. Open your GitHub Pages URL
2. Click **"Create Account"** and register with your email
3. Check your email for a verification link (Supabase sends one)
4. Click the link, then come back and log in
5. Go to **Upload Song**, drop in an MP3, and try it out!

---

## Sharing with Friends

1. Give friends your GitHub Pages URL: `https://YOUR_USERNAME.github.io/soundvault/`
2. They create their own account
3. Each person only sees their own uploaded songs — libraries are completely separate

> **Note on email verification:** By default, Supabase requires email confirmation. You can disable this in Supabase → Authentication → Settings → "Enable email confirmations" (toggle off) if you want instant access without email verification.

---

## Usage Guide

### Uploading Songs

1. Click **"Upload Song"** in the sidebar (or bottom nav on mobile)
2. Drag & drop your audio file or click to browse
3. The title and artist will be auto-detected from the filename if it's formatted as `"Artist - Title.mp3"`
4. Optionally click the cover art box to add album artwork
5. Click **"Upload Song"**

### Playing Music

- Click any song card or row to start playing
- Use the bottom player bar for all controls
- Click the album art in the player bar to see the current song

### Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `Space` | Play / Pause |
| `Alt + →` | Next song |
| `Alt + ←` | Previous song |
| `→` | Skip forward 5 seconds |
| `←` | Skip back 5 seconds |
| `↑` | Volume up |
| `↓` | Volume down |

### Search & Sort

- Use the search bar to filter by title or artist
- Use the sort dropdown to sort by date, title, or artist
- Toggle between grid view (album art cards) and list view

---

## Updating the App

When there are new versions of the app:

1. Download the new files
2. In your GitHub repository, click on the file you want to update
3. Click the pencil ✏️ icon (Edit) or drag the new file to replace it
4. Commit the change — GitHub Pages automatically re-deploys

---

## Storage Limits (Free Tier)

| Resource | Free Limit |
|----------|-----------|
| Database rows | Unlimited |
| File storage | 1 GB total |
| Bandwidth | 2 GB/month |
| Auth users | 50,000 |
| API requests | 500,000/month |

For a personal use case with a few friends, you're unlikely to hit these limits. If you do, Supabase's paid plan is $25/month with 100GB storage.

---

## Troubleshooting

**Songs won't play / "Could not load song" error**
- Check that your `audio` storage bucket exists and is named exactly `audio`
- Make sure the RLS storage policy was created correctly
- Try deleting and re-uploading the song

**"Failed to load library" error**
- Check your API keys in `config.js` are correct
- Make sure the `songs` table exists with all the required columns
- Check that RLS policy for the `songs` table is enabled

**Covers not showing**
- The `covers` bucket must be set to **Public**
- Make sure the SELECT policy on covers is set to `USING (true)`

**Can't log in after registering**
- Check your email for a verification link from Supabase
- Alternatively, disable email verification in Supabase → Authentication → Settings

**App shows "Configure Supabase" screen**
- Open `config.js` and make sure both values are filled in (not the placeholder text)

---

## Tech Stack

| Component | Technology |
|-----------|------------|
| Frontend | HTML5, CSS3, Vanilla JavaScript |
| Auth | Supabase Auth (email/password) |
| Database | Supabase (PostgreSQL) |
| File Storage | Supabase Storage |
| Hosting | GitHub Pages |

---

## License

MIT — use it however you like.
