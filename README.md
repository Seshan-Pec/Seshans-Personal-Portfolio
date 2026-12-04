# Personal Portfolio + Owner CMS + Visitor Portal

A modern, zero-build static portfolio designed for **GitHub Pages** with a built-in **Owner-Only Admin CMS** (upload project thumbnails, photos, PDFs/papers, manage all 8 sections, and customize fonts/colors live without touching code) and a **Visitor Login** (Name + Email tracking).

## Sections Included
1. **Home** — Hero intro, availability badge, and quick social links (LinkedIn, GitHub, Email)
2. **About Me** — Bio, highlights, and core skills
3. **Education** — Previous education and currently pursuing degree
4. **Internships** — Internship roles with offer letters, recommendation letters, completion certificates, and report cards
5. **Projects** — Thumbnail photo cards that open a rich modal with gallery photos, **PDFs / research papers**, and **web publication** links
6. **Certifications** — Earned & online verified credentials with verification links and certificate uploads
7. **Hackathons & Ideathons** — Events attended, roles, outcomes, and media
8. **Inspirations & Mentors** — Mentor cards with portraits, titles, and personal notes
9. **Contact Me** — Direct contact links and message form

---

## Running Locally (Preview Mode)
No build step is needed. Open the folder with any static server, e.g.:
```bash
python -m http.server 8080
```
Then visit `http://localhost:8080`.
In **Local Preview Mode** (before connecting Supabase), changes, uploaded PDFs/images, and visitor logins are stored in your browser (`localStorage` + `IndexedDB`). Demo Admin credentials in Local Preview Mode are `admin@portfolio.local` / `admin123`.

---

## Deploying Live to GitHub Pages + Supabase
GitHub Pages hosts static HTML/CSS/JS files. To enable **real owner-only login**, **cloud PDF/photo uploads**, and **centralized visitor logs** across all devices:

1. **Create a Supabase Project** at [supabase.com](https://supabase.com) (free tier).
2. **Create your Owner User**: In Supabase Dashboard → **Authentication → Users → Add User**, create a user with your email and a strong password. (Disable public signups in Authentication → Providers → Email if you want extra lock-down; RLS also blocks non-owner emails.)
3. **Run the Database & Storage Setup**:
   - Open `supabase_setup.sql`, replace `'YOUR_ADMIN_EMAIL@example.com'` (all 6 occurrences) with your exact owner email.
   - Paste and run it in Supabase **SQL Editor**.
4. **Configure the Frontend**:
   - Open `js/supabase-config.js` and fill in `url`, `anonKey` (from Supabase Project Settings → API), and `adminEmail`.
5. **Publish on GitHub Pages**:
   - Push this folder to a GitHub repository.
   - Go to **Repo Settings → Pages → Source: Deploy from a branch (`main` / `/root`)**.
   - Your portfolio is live at `https://<your-username>.github.io/<repo-name>/` — ready to link on LinkedIn!
