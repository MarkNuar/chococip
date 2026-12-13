# Setup

Interactive dessert recipe book in the style of the original PDF cards.
Static site (GitHub Pages) + Supabase (database and login). No build step.

- One category per recipe (Torte, Dolcetti, Basi, Farce, Toppings to start); editors can add new categories with an icon from the recipe editor
- Search by name, ingredient or category
- Recipe card styled like the PDFs, with a servings scaler (cake molds in `cm` scale by surface area) and print/PDF
- Login-only add / edit / delete, with reorderable ingredients and steps
- Shareable links: `#/r/<recipe-name>-<number>`
- Mobile-first, installable on the home screen ("Aggiungi a Home")

Without Supabase configured the site runs in **demo mode** (data from `demo/ricette-demo.json`, edits kept only in the browser).

## Setup

### 1. Supabase
1. Create a project at supabase.com (free tier is plenty).
2. **SQL Editor** → paste `supabase/schema.sql` → Run.
3. **SQL Editor** → paste `supabase/ricette.sql` → Run (imports the 16 recipes).
4. **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up" (email provider stays on).
5. **Authentication → Users → Add user → Create new user**: her email + a password, tick *Auto confirm*. Do the same for yourself if you want to edit too.
6. **SQL Editor**: authorize those emails:
   ```sql
   insert into public.editors (email) values ('her@email.it'), ('you@email.it');
   ```
7. **Project Settings → API**: copy the Project URL and the *publishable* (or legacy *anon*) key into `js/config.js`.

Security model: the key in `config.js` is public by design. `schema.sql` grants the site explicit access to `recipes` and `categories` (new Supabase projects no longer expose tables automatically); `editors` stays private. Row Level Security lets anyone read, but only logged-in users whose email is in `editors` can write. Sign-ups are off, so nobody can create an account.

### 2. GitHub Pages
Push this folder to a repo, then **Settings → Pages → Deploy from a branch → `main` / root**.
The site will be at `https://<user>.github.io/<repo>/`.

## Adding more PDFs later
```bash
pip install pdfplumber
python tools/importa_pdf.py path/to/pdf/folder -o nuove.sql
```
Paste `nuove.sql` in the Supabase SQL Editor. Re-importing the same file name updates the recipe instead of duplicating it
(note: this overwrites any web edits to that recipe). Category = first number of the file name, which is the category id
(1 Torte, 2 Dolcetti, 3 Basi, 4 Farce, 5 Toppings; categories added from the site get 6, 7, … — see Table Editor → categories).

## Files
- `index.html`, `css/`, `js/` — the site (`app.js` views, `data.js` Supabase/demo data layer, `icons.js` doodle icons)
- `fonts/` — Damion and Gochi Hand (SIL OFL), self-hosted
- `supabase/schema.sql` — table, trigger, RLS policies; `supabase/ricette.sql` — the imported recipes
- `tools/importa_pdf.py` — PDF → SQL importer
