# bookd: product decisions

The job: replace the Google Form + group chat + "wait, when are we meeting?" loop for in-person book clubs.
Most people are in one chapter, open the app about once a week, and want one of four answers:
what are we reading, when do we meet, what's next, and what did we think?

## What we kept from spine
Nominations, 2-7 book votes with a timer, chapters, head-to-head ranking, Open Library lookup.

## What we changed, and why

| spine | bookd | Why |
|---|---|---|
| Data in each browser | Shared server and database | Members have to see the same vote |
| Plain-text passwords | Salted scrypt hashes, server-side sessions | Real people will sign in |
| Nominations open only during a vote | A standing ideas pile, with "me too" | People think of books at random times; the pile is ready when a vote starts |
| Stars, then up to 6 comparisons | Loved / fine / not for me, then binary search | About 3 taps to place a book among 10, 6 among 100 |
| Stack-rank ballots | One pick, or "pick all you'd read" | Easier to explain; approval voting avoids split votes with 6-7 books |
| Admin-only comments | Notes visible to the chapter | Notes are conversation fuel for the meeting |
| Six permission flags | Member, moderator, owner | Three roles cover the real jobs |
| Usage dashboard | Removed | Not useful to a club |

## Rules that settle the edge cases
- **Counts appear after you vote.** Turnout always shows. You can change your vote until close. Ballots are never shown by name.
- **Ties and empty votes** go to the moderator, who picks from the tied books.
- **A winner queues as "up next"** if the chapter is mid-book, and starts when the moderator wraps up the current one.
- **Meeting votes** let people tick every time that works, since one pick hides the best overlap.
- **One ranking per person**, across every club and everything they read alone. A club's score for a book is the average of its members' overall scores.
- **Personal reading stays personal.** Clubs only see scores and notes for books they read together. Taste match uses the whole list but never names a book.
- **History says where a book was read.** Joining a club late doesn't add its earlier books. "I didn't read this one" takes a club book out.
- **A TBR book leaves the pile** when it's finished or ranked. TBR themes, notes and favourites lists are private.
- **Discussion questions are drafts** until that chapter's meeting starts, or until someone shares them by hand. Members see their own suggestions, never the draft or each other's.
- **Who decides:** a club with several chapters can let moderators pick books and write questions, or keep either with the owner. Club-level books means one vote across all chapters; club-level questions means one list that opens as each chapter meets.
- **Scores come from rank position.** Loved 7-10, fine 4-6.9, not for me 1-3.9.
- **Notes on the current book stay hidden** until you have ranked it, so nobody is spoiled.
- **Open or private is set per chapter**, so a club can have both.
- **People who are removed can't rejoin** through an open chapter or the shared link. A new personal invite lets them back in.
- **Meeting addresses are for members only.** Discover shows the date, never the place.

## Navigation
You, TBR, Reading (centre), History, Club. The Club tab opens on votes, with Books and People beside it and "All clubs" above it for switching and exploring.

## Left out on purpose
In-app chat (the group chat already does it), reading progress, AI features, social auto-posting.

## Next, in order
1. Password reset and Google sign-in (both need an email or Google account set up)
2. Reminders: vote closing, meeting tomorrow
3. Hosts and snacks on the RSVP list
4. Home-screen install, then app store wrapper
