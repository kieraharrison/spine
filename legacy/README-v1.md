# Spine — book club app

A self-contained book club app: nominate books, vote on them, track reading, rank what you've read, and organize events. Runs entirely in the browser — no backend or build step required.

## Setup on GitHub Pages

1. Create a new **public** repository on GitHub (e.g. `spine-bookclub`). Public is required for GitHub Pages on a free account.
2. In the repo, click **Add file → Create new file**, name it `index.html`, paste in the contents of the `index.html` from this project, and commit.
3. (Optional) Do the same for this `README.md`.
4. Go to **Settings → Pages**. Under **Build and deployment**, set Source to **Deploy from a branch**, choose branch **main** and folder **/ (root)**, and click **Save**.
5. Wait a minute or two, then open `https://YOUR-USERNAME.github.io/spine-bookclub/`.

Any future edit to `index.html` (committed to main) redeploys automatically.

## First run

- The **first account created becomes the platform owner** — only that account sees the platform usage dashboard (clubs, users, DAU/WAU/MAU, login trends).
- On the first-run screen you can optionally **load demo data** to explore a pre-built club. Demo accounts: Kai, Mara, Theo, June, Priya — password `demo`.

## How the core flow works

1. An admin **starts a vote** → the vote opens for **nominations**.
2. Members nominate books into that vote (details auto-fetched from Open Library, manual entry as fallback; re-reads trigger a warning you can accept or cancel).
3. The vote host **shortlists or rejects** nominations, then **opens voting** with 2–7 shortlisted books.
4. Members cast one final ballot (top pick or stack rank). Live tracker shows participation % and current standings.
5. The vote closes (on its timer or manually) and the winner lands on the shelf as **currently reading**.
6. Each member hits **"I finished it — rate it"** when done → star rating → head-to-head comparisons against up to 6 of their same-star books → personal ranked list updates. Written comments go to admins only.

## Important limitations (by design of this build)

- **Storage is per-browser (`localStorage`).** Data does not sync between devices or between different people's browsers. Two club members opening the site see separate, independent copies. To make it truly multi-user with shared data, the storage layer needs a real backend (e.g. Supabase or Firebase) — the app's data model is structured to make that swap straightforward.
- **Passwords are stored in plain text in the browser** — this login exists to model the user experience, not to provide real security. Don't reuse a real password.
- Clearing the browser's site data erases everything.
