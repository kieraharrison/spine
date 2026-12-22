# bookd

A mobile web app for running book clubs: vote on the next book, agree on a date, rank what you've read.

## Run it

Needs Node 22.13 or newer. There is nothing to install.

```
npm run demo    # sample clubs, at http://localhost:3000
npm start       # empty, for real use
npm test        # rules and server tests
python3 test/e2e.py   # browser walkthrough (needs Python Playwright)
```

In demo mode the sign-in screen has one-tap buttons for **claude-test** (member), **mara** (moderator) and **june** (owner). The demo password is `DEMO_PASSWORD` in `server.js`. Demo accounts are only created when `BOOKD_DEMO=1`, so never set that on a live site.

## Put it online

GitHub Pages can't run this, because clubs share data through a server. Use any host that runs Node and gives you a persistent disk. The start command is `npm start`.

| Setting | What it does |
|---|---|
| `PORT` | Port to listen on (default 3000) |
| `BOOKD_DB` | Path to the database file. Put it on the persistent disk |
| `BASE_URL` | Your public address, such as `https://bookd.example`. Needed for invite links and secure cookies |
| `TRUST_PROXY=1` | Set when the host puts a proxy in front, so rate limits see real addresses |
| `RESEND_API_KEY`, `MAIL_FROM` | Sends email invites through Resend |
| `TWILIO_SID`, `TWILIO_TOKEN`, `TWILIO_FROM` | Sends text invites through Twilio |

Without the email or text settings, "Send" opens the moderator's own mail or messages app with the invite written.

Run one copy of the server at a time: it keeps the working data in memory and writes every change to SQLite.

Opening `public/` from a plain web host (GitHub Pages, for example) gives a preview: sample clubs, saved only in that browser.

`.github/workflows/pages.yml` publishes that preview on every push to `main`. In the repository's **Settings → Pages**, set **Source** to **GitHub Actions**.

## How it fits together

- `public/core.js`: every rule (who may do what, votes, ties, rankings, what each person may see). No I/O.
- `server.js`: accounts, sessions, storage, vote timers, cover lookup.
- `public/api.js`: talks to the server, or runs `core.js` in the browser when there isn't one.
- `public/app.js`, `art.js`, `styles.css`: screens and drawings.
- `public/lookup.js`: Open Library search, descriptions and covers. Books without a cover photo get a drawn one.
- `docs/PRODUCT.md`: feature decisions and what's next.
- `legacy/`: the original spine build.

## Known gaps

No password reset, Google sign-in or reminders yet. See `docs/PRODUCT.md`.
