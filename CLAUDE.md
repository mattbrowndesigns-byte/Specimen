# Specimen — working notes

A personal design-inspiration library for a UI/product designer. Replaces a
Raindrop workflow: paste a URL, get an auto-captured screenshot plus
AI-assigned tags and a summary, then find it later in under five seconds. Full
requirements live in `02-project-spec.md` — read that first; it settles
decisions that shouldn't be reopened.

The owner is a designer, not a backend engineer. Explain infrastructure in
plain language and give exact click-by-click steps for anything in the
Supabase / Vercel / GitHub dashboards.

## Hard constraint: $0/month

Every architecture choice defers to this. No paid tiers, no metered bills.
Hence Supabase free (not Cloudflare R2 — R2 wants a credit card), Playwright in
GitHub Actions (public repos get free runner minutes, replacing a $17/mo
screenshot API), Gemini free tier, Vercel Hobby.

Gemini over Groq because tagging needs to *look at* the screenshot — two of the
four facets (block/pattern, aesthetic) are visual judgments a text-only model
can't make.

## Conventions

- Plain JavaScript, no TypeScript. Next.js App Router.
- No UI library. All styles hand-written in `app/globals.css`.
- UI-only React components go in `app/_ui/`. The underscore keeps that folder
  out of Next's routing.
- **All database access goes through API routes** using `supabaseAdmin()` and
  the service-role key. No client-side Supabase anywhere; the anon key is
  unused.
- Route handlers return `{ error: "message" }` with a status code; the client
  puts that string in an error state and renders it.
- `needs_review` is set true by AI enrichment and cleared by any manual PATCH
  edit — unless the caller passes `needs_review` explicitly (that's how the
  review queue's "Mark reviewed" works without touching other fields).
- SQL migrations are `supabase/schema*.sql`, applied **by hand** in the
  Supabase SQL editor, in filename order. There's no migration runner. Keep
  them idempotent (`if not exists`, `on conflict do nothing`).
- Commits: imperative subject, body explaining *why*, `Co-Authored-By` trailer.

## Secrets

Repo is public. Never commit secrets. Three places: `.env.local` (gitignored),
Vercel env vars (the app), GitHub Actions secrets (the capture workflow).
Names only: `SUPABASE_URL`,
`SUPABASE_SERVICE_ROLE_KEY`, `GITHUB_REPO`, `GITHUB_DISPATCH_TOKEN`,
`CALLBACK_SECRET`, `GEMINI_API_KEY`, plus `CALLBACK_URL` on the Actions side.

## Gotchas you would not guess from the code

**`capture.js` is off limits, with one exception on the record.** Validated in
M0 against four hard cases; every technique in it exists because a specific
site broke without it (realistic UA — Ramp served a text-only page to
`HeadlessChrome`; scroll-through for lazy loading; zeroed animations;
consent-banner hiding; a height guard). Known consequence left unfixed: a
mobile retry without device emulation overwrites the same file instead of
keeping the taller result, which the spec wants.

The exception, made on 2026-09-17 after the guard cost three captures in two
days: the height guard was rewritten, and nothing else was touched. It was a
`clip` at 20,000px passed to `page.screenshot`; it is now a crop in sharp at
`MAX_WEBP_HEIGHT` after the screenshot. See the WebP entry below for why both
halves of that were wrong. If any other technique in this file ever looks
wrong, it is still off limits — ask first.

**The Storage bucket is `Captures`, capital C.** Supabase bucket names are
case-sensitive. Every upload failed silently until this was matched.

**WebP cannot be taller than 16,383px, and the guard used to be at 20,000.**
The WebP container stores each dimension in 14 bits, so 16,383 is a hard
ceiling on the format rather than a preference, and every capture here is
written as WebP.

The old guard was wrong twice over. It only engaged above 20,000, which left a
3,617px band where the page was screenshotted whole and then failed to encode:
`[desktop] measured height: 17599px` then `[desktop] FAILED: Processed image is
too large for the WebP format`. attio.com died there on the desktop shot and
homestack.com on the mobile one, two days apart -- loud in the Actions log and
silent everywhere else, because the delivery script sends whatever it has, the
callback stores it, and the run reports success.

And the guard it *did* apply was a `clip` passed without `fullPage`, which is
viewport-relative and clamped to it -- so a 20,729px page came back as **one
screen** rather than as a clipped one. stripe.com's mobile capture is 390 x 844
and 29 KB, with no error in the log and a row beside it saying
`page_height: 20729`, because that column is read from `capture.log` and
records what the page *measured*, not what survived.

It is now `fullPage: true` always, with the ceiling applied afterwards as a
`sharp.extract` at `MAX_WEBP_HEIGHT` -- the only place the real height is
known. A page over the ceiling loses its tail rather than the whole capture,
which is what the guard was always for. Verified against a synthetic 390 x
18,025 PNG, homestack.com's exact mobile height: the old path throws the same
message the runner logged, the new one writes a 390 x 16,383 WebP, and a page
under the ceiling passes through untouched.

**Every destructive control wears `.danger-btn`, and the size comes from the
row.** Tinted red with a red hairline and red type -- red enough to read as the
one thing on a screen that cannot be undone, quiet enough not to court the
click. It had drifted: the tags page and the review queue rendered Delete and
Reject in the ordinary button language, the share modal revoked a link through
a `.link-btn`, and the capture caption deleted a day's screenshots through an
underlined word sitting between two navigation links. The class carries the
*colour* only; a tag row sizes its buttons 5/10 and a bulk bar 6/12, so each
gets a padding exception rather than standing a few pixels proud of its
neighbours. Removing something from a collection is deliberately not in this
set: it un-files a record rather than destroying one.

**The desktop/mobile switch is `.view-switch`, like every other set of options
where one is held.** Two bordered pills with a near-black fill on the chosen
one said "two buttons, and you have pressed this one". It takes `--field-bg`
for its track rather than the switch's own `--surface-sunken`, because
`.capture-panel` is painted in that colour and the holding shape would have
vanished into it, leaving one white pill floating on the ground. That token
exists for exactly this: a step below the surface in light, a step above it in
dark.

**A half-delivered capture is green everywhere.** `scripts/deliver-capture.js`
logs `no capture produced, skipping` and sends whatever it has; the callback
inserts it and returns ok; the Actions run reports success. So a site can end
up with a mobile capture, no desktop one, no summary and no tags -- the
callback guards `runEnrichment` on the desktop shot -- while nothing anywhere
says a word. Two places now read the state instead of assuming it, and neither
needed a column because the data already says it: `capture` rows exist and
none of them is `desktop`. `CaptureProgress` used to call any row a success,
which is the whole of "the bar said it was done and the card still says
Capturing", and the card's `pendingLabel` is a function of the record now --
no rows means the run is still going, rows without a desktop one means it
finished badly.

**Next.js `after()` does not reliably run on this Vercel deployment.**
Enrichment registered with `after()` simply never executed — captures landed,
tags never appeared, no error anywhere. It's now `await`ed inside the
capture-callback route, adding a few seconds to a GitHub Actions job nobody
waits on. Do not "optimize" this back into a background task.

**`export const dynamic = "force-dynamic"` does nothing in a `"use client"`
page.** Those pages still prerendered, so redeploys weren't visible without a
hard refresh. Fixed with `Cache-Control: no-store` in `next.config.js`.

**`body` is a flex column, so a short page still puts its footer at the
bottom.** `.page` takes `flex: 1 0 auto`. This is safe alongside `ModalShell`
only because `.modal-backdrop` is `position: fixed` — a fixed element is out of
flow and never becomes a flex item, so a portalled modal can't end up as a
sibling column.

**Modals must go through `ModalShell`,** which portals them to `<body>`. A
`transform`, `filter` or `backdrop-filter` on any ancestor makes it the
containing block for `position: fixed`; a card has two of those plus
`overflow: hidden`, so a modal opened from one rendered 64px wide inside it.
Don't hand-roll `.modal-backdrop`.

**`overflow: auto` + `max-height` around a very tall screenshot corrupts it.**
Full-page captures run 5,000–20,000px, and inside a clipped scroll container
the browser rasterizes them at visibly degraded quality (washed-out, moiré-like
text) even at exact 1:1. The stored files are fine; it's the render path. So
`.detail-capture` and `.crop-container` have no scroll clipping — the page
scrolls instead. Don't reintroduce a scroll box around a full-page capture.

**Use `max-width: 100%`, never `width: 100%`, on capture images.** A 390px
mobile screenshot stretched to a ~900px column is obviously blurry; desktop
captures hide the bug by only ever shrinking. Same reason `.detail-capture` is
capped at `min(1442px, 100%)` (1440 capture + two borders) and its mobile
variant at `min(392px, 100%)` — the detail page is full-bleed.

**The wordmark's hover is a colour wave, not a gradient, and that's the
second attempt.** It was a gradient with `background-clip: text` on the `<h1>`,
which cannot coexist with moving the dots. That clip is generated from every
glyph in the element's subtree and ignores what those descendants do to
themselves, so the h1 kept painting a full unclipped "i" — dot included —
behind the split copies: the moving dot rose off a static one that couldn't be
removed. (An earlier round had the opposite failure, the letters vanishing
entirely, because a moved or clipped child stops receiving the parent's
text-clipped background and inherited `transparent`.) One span per letter with
a staggered colour animation has no clip to fight over, reads as the same
sweep, and lets each part animate independently.

**Only the dot moves, and 18.45% is measured.** Each `i` is drawn twice and
each copy clipped — stem below the cut, dot above it — because a dot can't be
addressed separately from the stem it sits on. Lalezar's `i` has ink from
0.6825em above the baseline down to it, with the dot/stem gap centred 0.1625em
below the top of that ink; against a 1em line box whose baseline sits at
0.7045em, the cut lands at 0.1845em from the top of the span. It's all
relative, so the size can change freely — but a different wordmark face has to
be measured again. The duplicate carries `aria-hidden`, so the accessible name
is still "Kivli" and not "Kiivlii".

**An empty Wayback response is not an answer.** archive.org's availability
endpoint returns a snapshot for one timestamp and nothing for another on the
same URL, with captures plainly in the CDX index either side of both —
829studios.com reported "No Wayback snapshot" against months of them. The route
asks again without a timestamp before believing an empty result.

**Nothing may pick a random value in a `useState` initialiser.** `FeatureRotator`
did, so the server rendered one line and the browser another, and every page
carrying a rotator threw a hydration error and re-rendered that subtree from
scratch. Randomise in an effect after mount.

**Two behaviours, split by content type, not by page.** The shell *scales* —
utility bar, footer, dashboard, collections, favourites, a site's own page —
because a grid of things gets more useful with more room. Running prose is
*capped*, because its limit is the reading eye and not the window. There is no
`--grid-max`: nothing caps the shell any more. `--prose-max: 1080px` caps the
written pages and nothing else reads it.

**The 12-column grid is for page structure; the card mosaic is not on it.**
`--grid-columns: 12`, `--grid-gutter: 20px`, `--grid-margin: 24px`. At 1440 the
twelve tracks come to 97.67, so a 4-span is 450.67px and an 8-span 921.33 — a
span of n is n tracks plus the n-1 gutters inside it, which is why 4 + 8 comes
to 1392 and not 1372. The detail page is 8 + 4 (9 + 3 above 1900px, or a third
of a large monitor goes to a sidebar that has no use for it) and the written
pages are 4 + 8.

**The mosaic is sized by its smallest card, and that is the second answer.**
Spans were the first — large 4 of 12, medium 3, small 2 — and they read well at
exactly one width. A span turns a wider window into *wider cards*: a large card
is 824px on a 2560 monitor, three of them. Twelve columns can only divide into
3, 4, 6 or 12 across; there is no 5, 7 or 9. So `.grid` is
`repeat(auto-fill, minmax(min(var(--card-min), 100%), 1fr))` and each size class
sets one number (`--card-min-large: 380px`, medium 290, small 190), chosen to
reproduce 3/4/6 across at 1440 exactly. A large card then holds 397–504px from
1280 to 3840 while going 3, 4, 5, 6, 7, 8, 9 across. The mosaic keeps the
page's gutter and margins, so its outer edges still land where the bar and
footer do — the alignment that was ever worth having. Card edges agreeing with
master columns bought nothing, because nothing else on the dashboard is
column-aligned to them. The `min()` is load-bearing: without it a container
narrower than the card minimum overflows instead of dropping to one column.

**The margin is wider than the gutter, and the step comes out of the gutter.**
Equal at 24/24 the grid read as though the cards continued past the edge of the
page rather than sitting inside it. 28/20 fixed the relationship and was the
one pairing that divides 1440 into a whole track, but 28px was visibly too much
air at the edges — 24 is the margin this app wants, so the gutter carries the
difference and the track is fractional. Not worth chasing: the track is
fractional at every width below the ceiling regardless. Below 700px both drop
to 20/16, since on a phone content width is worth more than air at the edges.
Change either number and re-check the spans — the whole system derives from
them.

**The chrome bands are padded by `--grid-margin` and nothing else.** That one
declaration on `.utility-bar-inner`, `.site-footer-inner` and
`.shared-bar-inner` is what puts the wordmark, the content and the footer mark
on one line at every width. Two wrong versions came before it: hardcoded 24px,
which drifted the moment the margin was not also 24; then a `--grid-max`
ceiling with `margin: 0 auto`, which was correct only while `.page` was also
capped — the day the shell went fluid it centred the bar on a large monitor and
left the logo floating in from the corner. Anything new that spans the window
takes the padding and no ceiling.

**`.page-wide` is a no-op.** `.page` has no ceiling left to break out of. The
class stays because the markup uses it and because a page that wants to opt out
of something one day has somewhere to say so.

**The prose pages have their own type scale, built from a 20px body.** 20/30
body, 24 for h3, 32 for h2, a clamp to 52 for h1, 18 for the aside note, 16 in
a feature card. The old 15px body was why the copy never reached the right of
its column: a reasonable line length in a small size is a narrow ribbon in a
wide one. It's scoped to `.prose-page` and doesn't touch the library's own UI
sizes.

**`ch` does not measure characters, and trusting it cost 28 of them.** A `ch`
is the advance of the digit zero, one of the widest glyphs in a proportional
face, so `.prose-section p { max-width: 74ch }` resolved to 921px and fitted
**102** characters of real prose — while reading in the source like a
74-character measure. Measured, not calculated: set a long paragraph, divide
its width by width-of-100-characters-of-actual-text. The measure is now `34em`,
about 75, and `--prose-max: 1080px` sizes the 8-span copy column to 681px so it
lands in the same place without the paragraph having to hold itself back. Use
`em` for a measure; only use `ch` if the face is monospaced.

**The written pages are capped and centred, and flush left was tried first.**
Keeping them flush left preserved the title's alignment with the wordmark, and
it reads as a page that failed to load: at 1860 the canvas ends at 1080 and the
right third is void. Splitting that slack is what makes it look chosen — 390px
each side at 1860, 740 at 2560. It survives centring better than most documents
do because the section headings live in the aside column, so the canvas has a
real left edge to read instead of text floating in the middle. The cost is that
the title no longer lines up with the logo *above* 1080; below it, centring is
a no-op and the alignment is exact, so every laptop and phone is unaffected.
`.prose-page` just inherits `.page`'s `margin: 0 auto` now.

**The two columns are aligned by cap top, and the numbers are measured.** A
heading's line box starts about 7px above its capitals at 32px, so aligning
boxes leaves the eye seeing two different starts. The FAQ's first question
is pulled up by its row's top padding plus a negative margin, and that pair has
been re-derived once already: putting the chevron in a 36px holder centred the
question's text 4px lower and the row drifted 6.81px below its heading, which
is the whole reason this is measured and not a constant. Verified at 0.02px and
1.02px out on FAQ and about. Change a heading size and these want
re-measuring.

**`--brand-ink` is the wordmark's colour, and it isn't `--text`.** A very dark
purple, picked to land on the same contrast as the black it replaced — 16.25:1
against the page where #1a1a1a was 16.26 — so only the cast changed. It carries
the wordmark in the bar, the footer and the login card, plus the dashboard
headline. Dark mode flips it to a near-white with the same trace of purple.
The capture bar's `--ramp-*` stops run deep purple to lit orange, and the deep
stop is lighter in dark mode or it vanishes into the groove it sits in.

**Every modal's close is `.icon-btn` plus a pull-back, and it used to be a
character.** It was a bare `×` -- the multiplication sign, not a letter -- at
22px with no holder, which read as punctuation rather than as the control it
is, and didn't match the X the utility bar's own menu has always used. All nine
of them are `lucide-react`'s `X` at 18 inside `className="icon-btn
modal-close"`, so the geometry is the app's one icon button rather than a
second one that agrees with it by coincidence. `.modal-close` adds only
`margin: -5px -6px -5px 8px`: a 32px holder around an 18px glyph carries 7px of
its own padding, so the horizontal pull-back puts the mark where the head's
20px says it should be, and the vertical one keeps the head the height its
*heading* sets rather than the height its button does. Measured 58px before and
after, and the holder's right edge now lands on the arcade playfield's own 14px
inset.

**A shot is one colour at two alphas, not four colours in fifteen pixels.** The
first version ran the full capture-bar ramp along each bullet, deep to lit,
which is the right idea at the wrong size: four stops inside a 15px sliver come
out as a muddy speck rather than as the gradient they are quoting. It is
`--accent` now -- the app's own orange -- solid at the leading edge and fully
transparent at the back, so the thing reads as travelling. That needs
`--accent-rgb`, for the same reason `--brand-ink-rgb` and `--ramp-mid-rgb`
exist: a hex cannot carry an alpha. The ship gave up its glow at the same time
and got bigger, because at 22px with a halo it was reading as a smudge rather
than as a ship.

**The launcher is a porthole onto the game, not a badge in front of it.** Same
grey playfield, same purple ship, same orange shots, cropped to a circle. The
purple disc with a white ship it replaced was a second object made of the
game's parts rearranged, and pressing it swapped the two colours over. The
gradient stays but barely -- `--surface` to `--surface-sunken`, about one step,
with the bottom of it exactly the colour the playfield is. The 2px ring went
with the purple: it was there to cut a bright disc out of a pale page, and
against a disc that is nearly the page's own colour it would be invisible, so
the edge is a hairline and the glow is the only place the brand still shows.

**It slides, it does not turn.** The ship in the game has no rotation at all,
so a launcher whose ship pivoted on its nose was inventing a move the game does
not have. Still for the first three fifths of the cycle, then two darts and
back.

**The launcher fires its own shots, and they belong to the button, not to the
ship.** This is the reverse of the first version, and the reason is the reverse too. A
shot parented to the ship inherits the ship's movement and curves sideways as
it slides on, which is a mobile rather than a game. These are pinned to the x
the ship was at when it fired -- 16px for the left dart, 29px for the right --
and only travel up. The ship holds still at each end for the moment its shot
leaves, so the two line up without either knowing about the other. The button's
`overflow: hidden` clips them to the disc, and an element's own box-shadow is
not clipped by its own overflow, so the edge and the glow are untouched by
it.

Three numbers in there were arrived at rather than chosen. The gradient is
solid orange to 55% and transparent after, not a fade over the whole length:
across eight pixels on a purple disc a full-length fade spends most of itself
as a blend of orange and purple, which is brown, and the shot read as a smudge.
They carry a `box-shadow` glow, the same idea as the game's `shadowBlur` but
doing more work, because the thing being lit is this small. And the second is
half a second behind the first rather than a third, because at a third they
travelled close enough to touch and read as one long streak.

**The disc is the ramp's two purples, held at the top.** `--ramp-mid` to
`--ramp-deep` down the circle, with the lit end held for the first 32% so the
top still reads as the brand tone rather than as the midpoint of a fade.

**The launcher's ring is a spread shadow, not a border.** `box-sizing` is
border-box for everything in this stylesheet, so two pixels of border would
have come out of the 46px circle rather than going around it and the purple
would have shrunk to 42. `0 0 0 2px` layers with the glow already there and
costs the disc nothing. It takes `--surface` rather than a literal white: that
is the white of a card in light mode and the dark of one in dark, and a true
white ring around a purple disc in dark mode is a halo rather than an edge.

**The launcher's circle rocks and the ship inside it turns further.** The first
version animated the button alone, which looked like only the mark was moving
-- and it was: a rotating circle is indistinguishable from a still one, so all
you could see was the triangle. The button now has its own gentle
rotate-and-lift and the glyph has a wrapper with the bigger turn, on the same
period and the same delay, or the two drift apart inside a minute. Its pressed
state is a `filter`, not a `transform`: a running animation beats a plain
declaration on the same property, so a `:active { transform }` there would
simply never have appeared.

**There is a game in the corner while something is loading, and it is an
Easter egg on purpose.** A capture takes about a minute and there is nothing to
do with that minute. `Arcade.js` puts a small purple ship at the bottom left
for as long as work is in flight; pressing it opens a rock shoot. Nothing
explains itself until you press it, and the whole of the instructions is one
line, because a game you have to read about is not one you play while waiting
for a screenshot. The wiggle is four fifths idle -- a button that moves all the
time is one you learn to ignore in a minute, and one that twitches every five
seconds is one you look at.

Two rules hold it together. **The launcher belongs to the wait; the game does
not.** Opening it is a decision, so closing it is one too, and a resource that
describes itself in eight seconds must not slam the window on someone
mid-round. And **nothing in it is a hardcoded colour**: the playfield, the
rocks and the ship are drawn from the same tokens as the rest of the app, which
is the only reason it works in both themes, and the shots carry the capture
bar's own gradient. The one thing that can't be a token is the game-over scrim,
which takes `--overlay` rather than a tint of `--brand-ink` -- the ink token
flips to a near-white in dark mode, so a scrim built from it would have gone
from dark veil to white sheet with white type on it. The starfield is dimmed to
45% in light mode, where the same dots read as dust on the lens rather than as
space.

**`workInFlight.js` is a module-level counter, and it has to be.** The two
things that can answer "is something loading" are in different branches -- a
capture's panel is on the dashboard, a resource's is inside the Resources tab
-- so a shared boolean would have to be threaded through both. More
importantly, the thing that asks has to *outlive* both: a launcher rendered
inside `CaptureProgress` would unmount the moment the capture landed and take
the open game with it. It counts rather than flags, because two captures can be
in flight at once and the first to finish must not answer for the second.
`useSyncExternalStore`'s server snapshot is a flat `false`; nothing is ever
loading on a server.

**The high score is in `localStorage`, like the view switches and the search
history.** `specimen.arcade.best`, read and written through try/catch, because
a blocked store means no high score rather than a broken game. It is written
when a run ends *and* when the modal unmounts -- closing mid-round is the
common way to leave -- rather than every time the number moves, which during a
good run is several times a second. It shows at the foot opposite the controls
and counts up live while you are beating it, which is the only moment the
number is interesting.

**The feature list lives in `lib/features.js`, and two surfaces read it.** The
rotator picks a `short` line while a capture runs; `/features` lays the whole
set out with the longer `blurb`. Adding a feature in one place adds it to both,
which is the only way those two don't drift apart -- and the corollary is that
anything *not* in there is invisible in both. Resources, folders and sharing
had all shipped without a line in this file, so the rotator on an empty library
was still describing a product that only saved websites.

**The list is grouped by kind first, then by what works on all of them.** The
first four groups are the four kinds and hold only what is particular to each; the rest are by purpose. Grouping the
whole page by kind was the first idea: sorted, 20 of the 37 features belonged to
no one kind. `also` on a card is extra rotator lines, so merging two cards
loses no tip. State only what every kind a card names can do: "everything the
AI writes waits for review" outlived visuals, which aren't in the queue.

**/features is heading, line, cards, down the left edge, and it is the one
written page not on 4 + 8.** It was: sticky headings beside the cards, jump
cards at the top, two part headings, a closing panel sending you "back to your
library". A sticky aside earns its column beside long copy; beside a grid it
emptied as soon as its few words were read. The owner asked for all four to go.
Cards are two across because every group is even: an odd group leaves a hole.
The lede is at most three lines, on a phone too, so measure it if it changes.

**All colour comes from `:root` custom properties**; dark mode is the single
`:root[data-theme="dark"]` override block, so never add a raw hex. `--invert-*`
is the solid-dark-button pair, which flips to a solid *light* button in dark
mode. Two deliberate literal-colour exceptions: the chip-strip fade masks
(`#000` there is alpha) and the crop rectangle and handles, which sit on a
screenshot rather than on the app's surfaces.

**`<html>` needs `suppressHydrationWarning`.** `lib/theme.js`'s boot script
stamps `data-theme` before React hydrates, so the attribute is legitimately
absent from the server HTML; without the suppression every page logs a
hydration mismatch. It has to stay inline in `<head>` or the light palette
paints first and the theme arrives as a flash.

**GitHub resources are named from the URL, not the title** (`githubTitle` in
`lib/pageMeta.js`). GitHub's titles say where you are: a profile is "login -
Overview", so cleaning kept "Overview". A profile is the person's name, a repo
its name, a file or folder below it "name · repo", and a SKILL.md or README is
named after its folder. It needs no fetch, so a refused one still gets a name.

**Gemini model is `gemini-3.6-flash`.** `gemini-2.0-flash` is retired and 404s.
The `generateContent` request/response shape is unchanged.

**RLS is on, but it is not what separates accounts.** Every route still uses
`supabaseAdmin()` and the service-role key, which bypasses RLS by design — so
the isolation comes from route code filtering each query on the signed-in
user's id. RLS is the second lock: it stops the anon key, now exposed to the
browser for auth, being pointed at the REST API directly. Both layers matter
and neither is enough alone. A new table needs a `user_id`, `enable row level
security`, and every query in its routes scoped — miss the scope and the data
leaks even with RLS on.

**Ownership checks read the row scoped to the user** (`lib/ownership.js`)
rather than reading it and comparing after. Someone else's row then comes back
as "not found", which is also what the caller should be told — leaking the
difference between "doesn't exist" and "isn't yours" lets anyone enumerate the
library by id.

**Enrichment resolves the owner from the record, not from a session.** The
capture callback runs with no session at all (GitHub Actions authenticates with
`CALLBACK_SECRET`), so `runEnrichment` reads `site.user_id` itself. A
vocabulary from the wrong account would quietly tag one library with another's
words.

**Signup goes through `/api/auth/redeem`, never Supabase's own signup.** The
invite code is checked and consumed there, and the account is created with the
admin API. Supabase's signup endpoint knows nothing about codes, so leaving it
reachable would bypass the gate entirely. Email confirmation is off and auth is
email + password: Supabase's built-in mailer sends 2 messages an hour and only
to pre-authorised addresses, so magic links can't work until custom SMTP is
configured.

**`taggable` and `collection_item` are polymorphic and `target_id` has no
foreign key**, so deleting a site or component cascades to neither — delete
both explicitly (see the site DELETE route). Captures, discovered pages, and a
collection's own items *do* cascade.

**Favoriting must not clear `needs_review`.** Both PATCH routes clear the flag
on any manual edit, but `is_favorite` is excluded: starring something you
haven't read yet shouldn't quietly empty the review queue.

**Utility classes are written doubled** — `.icon-btn.icon-btn`,
`.link-btn.link-btn` — to reach (0,2,0) and beat container rules like
`.detail-actions button`, which are (0,1,1) and style bare elements. Without
it an icon button inherits 14px of padding into a fixed 32px border-box and its
icon collapses to a 4px sliver. Don't "simplify" them to one class.

**Discovered pages are curated, not exhaustive.** Enrichment asks Gemini to
*select* the pages standing for a site's distinct templates rather than
classify all thirty nav links, flagging them `page.is_representative`. Nothing
is deleted — the rest sit behind "Show all", and nothing flagged means "show
everything" so a failed enrichment can't make discovery look empty.

**Brand icons come from Google's favicon service first**, then the declared
`<link rel="icon">`, then `/favicon.ico`. This reverses an earlier decision to
avoid third-party icon services: a company art-directs the mark that represents
it in Google results, so it's the version designed for exactly this size, and
it always arrives as PNG rather than ICO. The trade is that rendering a badge
tells Google which domains are in the library. Google answers 404 when it has
no icon, so status is the whole test.

**An icon is chosen by its pixels, not by whether it loads.** Intercom's mark
was blurry because the resolver took Google's answer the moment it loaded:
asked for 64, Google sent its only Intercom icon, 48x48, and the 44px header
badge drew it at 88 device pixels. Asking for 128 changes nothing there --
Google quietly sends the size it has. So `resolveIconUrl` now measures every
candidate in parallel -- Google at 128, the declared icon, an undeclared
`/apple-touch-icon.png`, `/favicon.ico` -- and keeps the first in that order
that is at least `ICON_MIN_PX` (96), else the largest. Some sites have nothing
bigger anywhere (Intercom's best is 48), and those stay a little soft; the rule
is that we never keep a smaller file than the site offers. Grow the badge and
raise `ICON_MIN_PX` with it. A rule change only reaches rows saved after it,
so `node scripts/refresh-icons.mjs` (dry run; `--write` to apply) re-asks for
every site, resource and visual project. The badge side of the same lesson
is in `Favicon.js`: filled marks scale 1.08 to meet the border, stored Google
URLs are drawn at 128, and no icon at all draws a letter.

**Whether an icon fills its badge or is inset is measured, not guessed** —
`lib/iconShape.js` counts opaque pixels and compares to 0.70. The number that
matters is pi/4 (0.785, a circle inscribed in its square): a disc-shaped mark
lands just under it, a square tile at 1.0, a floating glyph far below. Corner
sampling can't tell a disc from a glyph and got Ramp wrong.
`/api/sites/backfill-favicons?force=1` re-resolves and re-measures every row.

**The AI's tag vocabulary is read live from the database** (approved tags
only), never hardcoded — so renaming, merging or deleting a tag immediately
changes what the AI may pick next time.

**AI-proposed tags start `is_approved = false`; manually typed tags are
approved immediately.** A human typing a tag in is itself the review. This is
what stops vocabulary drift (`minimal` / `minimalist` / `clean minimal`).

**Capture timeline groups by exact `captured_at`.** The callback sets one
timestamp per run so desktop and mobile land on the same point. Anything that
writes captures must preserve that.

**Two oranges, and greys darker than they look.** `--accent` is the brand tone
for marks — the notification dot, the AI sparkle. `--accent-solid` is the one
that carries white text, and it's darker because the brand tone under white is
3.74:1, which fails AA for a button label; dark mode solves it the other way,
keeping the bright orange and darkening the label to 5.49:1. `--text-muted` and
`--text-faint` were also raised (from #6b6b70/#9a9aa0): faint text was 2.8:1 on
white, which is decoration with words in it, not readable text. Both now clear
4.5:1 on the page and on a card. What still fails, deliberately: `--border-strong`
is 1.4:1 against a surface where WCAG 1.4.11 wants 3:1 for control boundaries —
fixing it would mean visibly darker borders on every control in the app.

**The specimen is drawn off the live site, by the browser, for free.**
`analyze.js` renders "Aa" to a canvas in the page being analysed -- which has
the licensed font loaded -- crops to the ink and stores a white-on-transparent
PNG in the font row. The app shows it as a CSS *mask* tinted with `--text`, not
as an image: white artwork would be invisible in light mode. This replaced
loading Google Fonts to fake a specimen, which could only ever be right for the
faces that were already free. No model is involved, so it costs nothing per
site. A face the canvas can't draw falls back to naming the family and then to
a generic of the right species.

**Typefaces are reported by role, not by share.** Headline / Body & UI /
Accent, computed in `analyze.js` from display ink against body ink. "87% of the
text" only ever restated "this is the body face".

**Hidden sites are out of the grid but still in search.** `site.is_hidden` is
filtered in `fetchSitesList`'s default path only. A hide with no way back would
be a trap, since the grid is the only route to a site's page — searching is the
way back. Like favouriting, hiding does not clear `needs_review`.

**A discovered page is named after its own URL.** Link text is written to
persuade -- "Our mission and team" -- and a nav link built from two spans comes
back as one run-on string with no space in it. `/about-us` is About Us on every
site there has ever been. `page.utility_label` from enrichment is the fallback
for a path that says nothing (`/p/9f2c`), and the raw link text is last.

**Pages are ranked by prominence, not classified by template.** `page.tier` is
primary / secondary / tertiary. Asking what *kind* of page it was put an FAQ
index and one FAQ entry side by side as equals, and five product pages that are
one template shown five times.

**`block_pattern` is an inventory; the other facets are descriptions.** It
takes up to 8 tags where the rest take 2, and enrichment is asked to work down
the screenshot naming every distinct section.

**Every block value is family-then-variety, and a closed list beats an
instruction.** Nav, hero and footer are on every site ever made, so a tag that
names only the family matches everything and finds nothing. The prompt had said
that since the beginning -- "never tag it as just hero", "not footer" -- and it
did not matter, because `Footer`, `Accordion`, `Tab Block`, `CTA Band` and
`Logo Wall` were all still *in the closed list the model is told to pick from*.
829studios.com came back wearing five of them. The instruction was arguing with
the menu, and the menu won.

The families are the ones in the Propel design system, which is the vocabulary
this library's owner already designs in: Hero, Logo, Card, Text, Media, Stat,
Tab, Accordion, Testimonial, CTA, Layout, Table, Archive, plus Nav and Footer,
which Propel treats as global chrome rather than blocks. The varieties are what
a designer can see in a screenshot and would search for later -- what carries
the block, how it is laid out, and whether it moves. `Logo Strip` and `Logo
Carousel` are different findings and the arrows are how you tell.

A handful of patterns keep standalone names (Marquee, Timeline, Pull Quote,
Before / After) because they are already specific enough to find something.
Anything that was a family in disguise moved into one: Stat Band became Stat
Strip, Bento Grid became Card Bento, Pricing Table and Comparison Table became
Table varieties. `schema_m15.sql` renames rather than replaces, so a site
tagged Logo Wall is tagged Logo Strip afterwards with every link intact.

**Card tags are measured, not counted.** `TagRow` renders every chip once,
reads their widths back, then keeps the number that fits on one line with room
for "+N more". A count per card size can't do it — "Ecommerce" is twice the
width of "SaaS" and the grid reflows at every breakpoint. It re-fits on every
render *and* on a ResizeObserver: the size switch changes widths through a
re-render, and a browser that isn't painting (a hidden tab) delivers no
observer callbacks at all, which is also why this can't be verified through a
hidden preview pane.

**Colour names are generated, not looked up.** A table of the 148 CSS colour
names sounds right until an off-white comes back as "Linen". `lib/colorNames.js`
describes the colour instead — lightness, then chroma, then hue — so #f7f4f1 is
"Warm off-white" and #211006 is "Muted brown". Brown and navy are the two
hand-written exceptions, because "dark muted orange" is not what anyone says.

**Each analysis keeps the one it replaced.** `style_history` on `site` holds up
to twelve prior readings, newest first, pushed by the analyze callback. A
library of design work is the right place to notice a redesign, and that's only
possible if the previous reading survives the next one.

**`analyze.js` exists because `capture.js` is off limits.** Reading a site's
palette and typefaces needs a rendered DOM, which means Playwright, which means
the Actions runner — but not an edit to the validated capture script. So it's a
second script and a second page load in the same job, plus its own
`analyze-dispatch.yml` so a site can be re-read without a new capture. It runs
*after* delivery in `capture-dispatch.yml`, with `continue-on-error`, so a
failed style read can never cost the screenshots.

**Colours are measured, not parsed.** A stylesheet declares thousands of rules
the page never paints, and frequency in CSS says nothing about area on screen.
`analyze.js` walks the rendered DOM and weights each colour by the area it
actually covers — backgrounds less what their children paint over, borders as
perimeter x width, text as *ink* (about 14% of the em square per character, or
one paragraph would outweigh a hero panel), SVG fills by bbox. `<img>`,
`<video>` and `url()` backgrounds are skipped, which is the point: a palette
taken from pixels reports the photography, not the interface. Gradients are
kept — they're drawn UI — with the element's area split across their stops.

**A site that declares no background still has one.** Stripe sets neither
`html` nor `body` background and lets the browser canvas show through; without
the synthetic canvas entry in `analyze.js`, the colour covering 70% of the page
was missing from its palette entirely. Body wins over html, white is the
fallback.

**A computed colour is not always `rgb()`, and assuming it was cost ramp.com
its whole palette.** A stylesheet that declares `lab()`, `oklch()` or
`color()` gets that syntax back from `getComputedStyle`, and `parseColor`
returned null for anything else -- so Ramp's lime CTA (`#e4f222`), its warm
off-white and its near-blacks were silently dropped and the panel said black
and white. Non-rgb colours now go through a 1px canvas, drawn opaque with the
alpha lifted off first, since a canvas pixel is premultiplied and a faint fill
comes back with its channels rounded away.

**Only SVG shapes paint, and they are weighed by screen area.** The same
reading said Ramp was 70% black on a white page. Every element under an
`<svg>` was weighed by `getBBox`: a `g` re-counted every shape inside it,
shapes in a `clipPath`, `mask` or `defs` counted though never drawn (default
fill: black), and `getBBox` is in viewBox units, so a 2880-wide viewBox drawn
at 1119px weighed 6.6 times its real area. Now only path / rect / circle /
ellipse / polygon / polyline / line / text / use count, outside those
containers, by their on-screen box. x-energy.com reads the same before and
after, teal accent included.

**Area is the wrong question to ask about an accent, so one is rescued from
under the floor.** A call to action is deliberately small and deliberately the
most saturated thing on the page, and those two properties are linked --
weighting purely by painted area throws away the one colour the designer
actually chose. x-energy.com's teal is `#00d5cf` on a single newsletter
button: 0.0157% of painted area against a `MIN_SHARE` of 0.2%, sixteen times
under, while being the only colour on the site with real chroma (213 against
45 for the next). So `analyze.js` readmits up to two colours from under the
floor when they are painted on something clickable *and* have chroma >= 60.
Both halves are load-bearing: without the control test this readmits every
stray tint, and without the chroma test it readmits every dark grey button --
x-energy's own `#1a3847` search button is the case that proves the second,
and it is correctly left out. Their real shares are stored unchanged and the
role is `accent`, so the bar still reads dominant to minimal with the accent
at the minimal end.

**The palette bar compresses widths and stores true shares.** Painted area is
brutally top-heavy — a page background routinely holds 80% — so a literal bar
is one white rectangle and five slivers. `SiteStyle.js` raises each share to
0.55 for width only; the real percentage is on every swatch.

**`document.fonts.check()` is not an availability test, and treating it as one
was a silent lie in two places.** It answers "would this text render", and text
always renders — in a fallback — so
`document.fonts.check('64px "ThisDoesNotExist"')` is **true**. It returns false
only for a face the page *declared* and hasn't loaded, which means the answer
also flips with the weight you ask about: squareup.com declares Square Sans
Text at weights it never loads, so asking at 400 said no and 700 said yes. It
was guarding both the specimen and the ink attribution, so a face nobody
rendered could be named, measured and drawn from the runner's default serif.
`isAvailable()` in `analyze.js` now tests whether naming the family changes
what gets drawn, against all three generics — one is not enough, because a
face can coincidentally match one generic's advance widths but not all three.
Weight-free on purpose: Cash Sans ships no 700, and a synthesised bold is
still Cash Sans.

**The naming pass sees the letterforms, because the name lies.** `identifyFonts`
used to get a CSS string and nothing else, so it answered the way the string
reads: Square's "Exact Block" came back "heavy geometric display", matched to
Syne — a sans. It is a transitional serif whose own fallback stack is Georgia
and Times New Roman. `analyze.js` now draws a second specimen for the model,
black on white with more glyphs than "Aa", passed as `specimen_probes` keyed by
family and deliberately *not* on the font rows so a throwaway image can't reach
the database. With the image the same call returns "transitional serif" and
Lora / Freight Text. It costs nothing — the page is already open and already
has the font.

**Matches may be loose but must never cross species.** A serif answered with a
sans sends someone to look at something that could never stand in, which is
worse than nothing; but an empty slot where a designer wanted a starting point
is its own failure. So the prompt ranks those two rules explicitly: stay in the
species and temperament, then reach for the nearest relative rather than
returning null, and say in the note how near it is.

**A face's role is measured from where it is set, and the footer counts.**
squareup.com looks like Square Sans Text should be the UI face — it is the one
named after the company. It isn't: Cash Sans carries the 16px body copy
(3,259 characters of it in the content area) while Square Sans Text VF is
almost entirely the footer, 1,119 characters of legal and nav chrome. Exact
Block is display only, 24px and up. The panel's Headline / Body & UI / Accent
was right and the intuition was wrong, which is worth remembering before
"fixing" a role that looks surprising.

**Font and foundry links are checked before they're stored.** Gemini names the
typeface, its foundry and the nearest Google/Adobe equivalents; every URL it
returns is then fetched, and anything that doesn't answer is dropped rather
than rendered. Both font services return a real 404 for a name they don't
have, which is what makes this work — and what lets the model suggest freely.
A font that *is* on a service gets a link to itself there rather than a
substitute, including the self-hosted Google fonts half the web serves.

**The analyze callback stores the measurement before it names anything.**
Colours, roles and specimens are measured in a real browser and cost nothing
to keep; names, foundries and Google/Adobe matches depend on a model and on
other people's uptime. squareup.com is why the order matters: three custom
faces, so every match check missed, the route ran past its 60s limit, and a
perfect reading of the palette died with the request — the step showed green
in Actions because `continue-on-error` reports a failed step as success. So
there are two writes, and the naming pass also has a `DESCRIBE_BUDGET_MS`
ceiling. The worst case is now a panel with real colours and unnamed faces.

That ceiling started at 35s, which was *inside* the work rather than outside
it. Timed against x-energy.com: the identify call alone, with two specimen
images attached, is 22.9s, and `describeFonts` then spends up to 8 more on a
foundry and two font services — ~31s on a good run, so anything slower came
back with colours and unnamed faces, which is exactly what x-energy did. It is
45s now. Note what is still unsolved: `callGemini` retries at 2s, 4s and 8s, so
a naming pass that hits a 503 can still miss its window, and unlike enrichment
there is no queue to catch it — the names simply wait for the next re-read. If
this recurs, the fix is to give naming its own request and its own 60s rather
than sharing one with the measurement write.

**`firstResolving` checks its candidates in parallel, and that is the fix, not
a tidy-up.** Sequentially it cost the *sum* of its misses — three Adobe slugs
at 4s each, twice over for a face with no match, ~24s per font — which is what
put that request over the limit in the first place. Preference order is still
honoured; only the waiting is shared.

**A font card says "no close match" only where the check actually ran.**
`described` means the Google and Adobe lookups happened for that face, and
nothing else — so it is absent on a row the write-first callback stored and
never named, on a face the model declined to name, and on the rows handed back
when the identify call fails. None of those were checked, and a card that
claimed otherwise would be inventing a result.

**`provider` was the wrong stand-in for that, and it took a while to bite.**
Rows predating the flag were recognised by `provider`, on the grounds that the
naming pass was the only thing that added one. That stopped being true when
`describeFonts` moved the provider into the `base` mapping it builds *before*
calling the model -- so a row whose identify call threw carried a provider and
no names, and `named()` called it checked. 829studios.com's Onest is on Google
Fonts, and the card said "No close match found on Google or Adobe Fonts" about
a face nothing had looked up. It keys on `display_name` now, which only the
naming pass writes and which the old rows have.

**Google Fonts can answer for itself, so a failed naming pass still asks it.**
Whether a family is on Google Fonts is a question Google answers, not Gemini:
the specimen URL is the measured family name, and the service returns a real
404 for a name it does not have (tested -- Onest and Inter 200, a nonsense name
404). So `describeFonts`'s catch path now runs that one check per face before
giving up. No foundry and no Adobe, whose slugs need guessing, and no
`described`, so the card still reports the face as unchecked -- but the link
that needed no model survives a 429.

**Retrying a 429 in the same request cannot work, and it was doing it four
times.** The sleeps are 2s, 4s and 8s, so all four attempts land inside about
fifteen seconds -- and a per-minute quota does not reset in fifteen seconds.
Every retry hit the same closed window, failed identically, and spent three
more requests of the quota that was already gone, inside a route with a
60-second ceiling. `RETRY_NOW_STATUSES` is the 5xx set only now: a busy server
is worth waiting eight seconds for, a spent quota is not. A 429 is still
*retryable* so the queue takes it, and the queue's first backoff is two
minutes, which is the wait it actually needed.

**The naming pass has its own queue now, and it dispatches rather than calls.**
Tagging had one since schema_m11 and naming never did, so the two halves of a
save behaved differently against the same rate limit: a 429 on the tags filled
itself in within the hour, a 429 on the typefaces waited for someone to press
"Re-read Colours & Type", and mostly nobody did. Four of the twelve most recent
sites were carrying measured, unnamed faces. `schema_m16.sql` adds
`fonts_state` / `fonts_attempts` / `fonts_next_at` with the same ladder and the
same eight-attempt cap as enrichment.

What is different is the drain. It re-dispatches the whole analyze run instead
of calling the model again, because naming needs the specimen probes to see
letterforms rather than trust a font name, and those are deliberately never
stored -- so there is nothing in the database to name *from*. Re-rendering them
in a browser that is opening the page anyway costs a free runner minute;
keeping throwaway images in the row costs a decision that was already made the
other way. It also means that drain spends no Gemini quota and no time in the
request, which is why it runs after the two that do.

**A naming retry must not push a style-history entry.** The retry is the same
page read again minutes later, not a redesign. Eight queued attempts would have
pushed eight identical entries and evicted the twelve readings the history
exists to keep, so the push is skipped when the site is already in the naming
queue.

**A finished reading arrives in two writes, so the client waits for both.**
Stopping the poll on `analyzed_at` was right when there was one write; after
the write-first fix it meant three checked font matches sat in the database
until the next reload, and the panel looked like a face with no match rather
than one still being looked up. `SiteStyle` now keeps polling while any face
is unnamed, bounded by `NAMING_GRACE_MS`, and the card says it is checking
rather than showing an empty slot.

**Both style panels keep their heading and their shape when empty.** The
placeholders reuse `.palette-bar`, `.font-card` and `.font-sample` and only
fill them, so a card is 82px and the bar 46px whether or not there's a reading
— nothing moves when one lands. They pulse only while a run is in flight, and
an *analyzed* site with nothing to show gets words instead, because a finished
reading that found nothing is an answer and not a pending state.

**`palette` and `fonts` are jsonb on `site`, not tables.** They're always read
with the site and never queried across rows, so a join buys nothing — and
columns inherit the site's own RLS instead of needing a policy, a `user_id`
and a scoped query in every route, which is the part that's easy to get wrong.

**The free tier is 20 requests a day, per model, and that is the whole
budget.** Google names it when it refuses you: `quotaId:
GenerateRequestsPerDayPerProjectPerModel-FreeTier, quotaValue: 20`. Not per
minute, which is what the symptoms look like and what this was wrongly assumed
to be for a while. A site save spends two of those -- tags first, typefaces
second -- so one model is about ten saves a day.

Measured against the real job history: 34 requests on 4 Sep, 22 on the 5th, 34
on the 17th, against a cap of 20, with every other day in single figures. It is
not a leak, it is that a working session is three times the daily budget. The
sites carrying measured-but-unnamed typefaces are the ones saved on those days,
because naming is the second call and the second call is the one refused.

**Token size is not the constraint, and assuming it was sent this down a blind
alley.** A 15,311px full-page capture costs 1,090 image tokens. An 800x450
thumbnail costs 1,100. Gemini normalises every image to about the same budget
whatever its size, so the entire project has spent perhaps 112,000 tokens in
its life. Requests are scarce; tokens are not.

**"Per model" is the useful half, so `GEMINI_MODELS` is a list.** A second
model is a second allowance on the same key. `callModel` does one model with
the 5xx retries; `callGemini` walks the list, and moves on for a 429 or a 5xx --
never a 400, which would be wrong at the next model too. A 503 used to stop the
walk, on the grounds that it had been waited out: on 2026-11-23 the first model
was spent, the second busy, and the third never asked. A model with others
behind it now gets two attempts, the last one four, all inside `BUDGET_MS`
(50s), which also caps the attempts that used to get 50s *each* in a 60s route.
A vision call's timeout doesn't move on: it has spent the next model's time, and
shortening it would cut off the capable model's slow good answers. Text-only
calls (`describeResource`, `guessSiteName`) are the exception: they answer in
seconds, so each model but the last gets 15s (`TEXT_MODEL_TIMEOUT_MS`) and a
timeout moves on. On 2026-11-30 the first model hung on every resource save for
an hour, 50s apiece, and the other two were never asked. One model busy means the
day isn't declared spent. The fallbacks are not a downgrade, they are the days that used to fail:
the capable model answers whenever it can, and the others only ever see a
request that would otherwise have been refused outright. Both were tested
against a structured vision request before being trusted with one.

**A full-page screenshot as one image is a screenshot the model cannot read.**
This follows directly from the normalising above: 1440 x 15,311 squeezed into
the detail of a postage stamp cannot show the arrows on a carousel or the tabs
under a panel, which is exactly what the block vocabulary asks it to see.
`screenshotParts.js` cuts the page into near-square sections with a 12% overlap
and sends them as several parts of the SAME request -- 3,218 tokens against
1,072 for the whole, three times the detail, and **the same one request**, which
is the only currency that is scarce. Every failure in there falls back to the
whole image, because slicing is an improvement on the picture and never a
condition of getting one.

**Slicing makes the model see several pages unless you tell it otherwise.**
First run after it went in came back with Hero Split twice and two footers: it
was reading each section as its own page. The prompt now says the images are
one page with one navigation, one hero and one footer *in total*, and that
block_pattern is an inventory of distinct kinds with each value returned at most
once. Seven values, no duplicates, after.

**The markup answers what the picture cannot, and movement is the whole
reason.** A capture freezes animation on purpose, so a carousel mid-slide and a
static row are the same picture -- the pagination on 829studios.com's hero is
three faint dashes, and it was tagged Hero Split twice. `pageStructure.js`
fetches the page's HTML (one GET, no model cost, 8s timeout, null on any
failure) and reads what the build left behind: blocks the site names in its own
class attributes, section headings in order, `aria-roledescription="carousel"`,
slider libraries, `role="tablist"`, `<details>`, forms, tables, video.

How good that is depends entirely on how a site was built, and the spread is
enormous. 829studios.com is WordPress with ACF and hands over
`hero-display > hero-slider-slide > text-lead > logo-carousel >
related-case-study > tab-graphic > text-row > footer-cta`, which is most of the
answer in the site's own words. stripe.com and attio.com hash their class names
and give up nothing. So this is evidence beside the pictures, never instead of
them.

**Two things about that had to be got right, and both were wrong first.**

The skip list has to match on substrings, not whole names. Matching whole names
let ten `navigation-link` / `navigation-submenu` / `navigation-columns` variants
through, and because nav markup comes first in the document they filled the
list and pushed `hero-slider-slide` and `logo-carousel` off the end of it. A
name that extends one already kept is dropped too -- `tab-graphic-tab` is part
of `tab-graphic`, not another block.

And movement has to be stated as a rule, not offered as a hint. With the
evidence merely present and the prompt saying the pictures win where they
disagree, the hero came back Hero Display Type twice while the markup sat there
calling it `hero-slider-slide`. `describeStructure` now pulls the motion words
out into their own sentence and says the screenshot cannot contradict them.
Hero Carousel on the next run. On layout the pictures win; on movement the code
wins, because the picture has no opinion to offer.

**A rate-limited enrichment is queued, not lost.** Gemini's free tier is one
pool shared by every account on the deployment, so two people saving at once
can trip the per-minute limit. `runEnrichment` tells a retryable failure (429,
5xx — flagged on the error by `lib/ai.js`) from a permanent one, and queues the
first with an exponential backoff. The queue drains three at a time every
fifteen minutes; three, because the queue exists precisely because too many
requests arrived at once.

**The queues run on Supabase's clock, because GitHub's was hours late.**
`enrich-queue.yml` asked for every fifteen minutes and GitHub started it 3-5
times a day through November 2026 (median gap 4.5 hours, worst 10.5). Every run
succeeded, so nothing looked wrong. `schema_m27` schedules the four queue
routes with pg_cron + pg_net; the workflow stays as a six-hourly backup. The
scheduler's key is made by the migration and kept in `app_state`, so it can
start a queue and nothing else (`lib/queueAuth.js`, fails closed). Each
authorised run writes `queue_ran:<name>` there, which is how to check it.
Don't move the job bodies into a function in `public`: the anon key could call
it. The production URL is written in the jobs, so a new domain means re-running
the file.

**A shared library arrived with no components, and nothing said why.**
`component` has never had `favicon_url` / `favicon_fills` -- a component's icon
is derived from its `source_url` when it renders -- so selecting them in the
public read errored, and the read destructured `data` alone and returned `[]`.
An empty array is indistinguishable from an empty library, so the share went
out silently missing a whole tab. Every read in that route now goes through
`checked()`, which logs the failure. Destructuring `data` without `error` from
a Supabase query is the bug pattern: it turns "your query is wrong" into
"you have nothing", which is a sentence the UI will happily render.

**Measure the ink, not the box, before "fixing" the wordmark's alignment.**
The shared bar looked like its mark sat low against the button, and the box
centres said 34.29 against 29.00 -- a convincing 5.3px. That number is
worthless: the border box is 44px because Lalezar declares a descender "Kivli"
never uses, which is the whole reason the trim margins exist. The *glyph*
centre, computed from the measured baseline at 0.7045em and ink top at
0.6825em, was 28.27 against the button's 28.00. It was already centred to
0.27px, and correcting the phantom 5.3px would have pushed a correct lockup
visibly high. The real defect was the bar being 2px shorter than the
dashboard's, because `.shared-cta-btn` took `--control-h` (32px) while the Add
button it mirrors is 34 -- both bands pad 12px around their tallest child, so
the button's height *is* the bar's height.

**`RecordGrid` tabs only when it's holding more than one kind.** A collection
of six websites has nothing to separate and a one-tab strip is furniture; a
mixed one answers the question someone opening a shared collection actually
has. The resource tab renders rows, not cards, for the same reason the
dashboard's does -- a resource has no picture and a card built around a missing
one is mostly empty rectangle. Favourites gets this for free, which is correct:
it's the same mixed grid.

**The shared page has its own footer, and must.** `SiteFooter` lists
Favorites, Collections, Manage Tags and Review Queue -- four links that all
bounce a stranger off the login screen. `SharedFooter` carries only the three
pages that explain what they're looking at. Same rule as the utility bar:
nothing in the app's chrome applies to someone without an account, so don't
reach for it.

**Nothing in a shared page's chrome may assume brand knowledge.** "Get Kivli"
means nothing to someone who has never heard the word; the button says
"Create Your Own" and the panel's is "Create Your Library". The "N items,
shared with you" line is gone too: the tabs carry their own counts, and a
reader who followed a share link does not need telling that it was shared
with them.

**A share has a scope, and each scope is its own row with its own token.**
`kind` is now library / sites / components / resources / collection / folder.
Sharing used to be all-or-nothing, which with three tabs is an over-answer:
sending someone your component crops is no reason to hand over 150 saved
websites. Separate rows are what make the links independently revocable —
killing the components link must leave the library link working — and
`share_one_per_target_idx` already keyed on (user_id, kind, target) so it
needed no change. `folder` points at one `resource_type` tag, and the share
route checks that facet explicitly: without it a link could point at an
aesthetic and render an empty page.

**A cut-off resource summary has More, not an info button.** A resource has
no viewer for a Details panel to sit beside, and a fourth icon beside Edit
would have opened a second panel holding the same things. `ClampedSummary`
shows More only when the clamp is hiding something (it measures), expands in
place, and lifts over the row's stretched link so it opens the sentence rather
than the site. List and card views; headlines stay title-only.

**Sharing a single resource was asked for and deliberately not built.** A
resource *is* a URL. "Sharing" one is sending that URL, which is what the row's
title already is — a share page wrapping one link would be a redirect with
branding on it. Folders and the whole tab are the units that mean something.

**The owner's name lives in `auth.users.raw_user_meta_data`, not in a table.**
It is one string read in two places (the share payload and the account menu),
and a table would need a user_id, RLS, a policy and a scoped query everywhere
it was touched. `displayNameFor()` falls back to the capitalised local part of
the email, which matters more than it looks: every account that predates the
field has no name, and a page reading "'s inspiration library" is worse than
the generic title it replaced. The name is resolved from the auth record on
every public read rather than copied onto the share row, so renaming yourself
renames every link you have already sent.

**`Wordmark` is a component because the one page strangers see was the one page
the mark sat dead on.** The animation was keyed `.utility-bar
a.utility-bar-title:hover`, and the shared page had a plain `<h1>Kivli</h1>`
beside it — same font, no letter spans, nothing to animate, and 30px against
the bar's 44px. The letters now come from `app/_ui/Wordmark.js` and the hover
is keyed on `.wordmark-link`, which the utility bar, the shared bar and the
login card all carry. Anything else that shows the mark takes that class and
sets only `font-size`; the em-based descender trim is the same everywhere
(`margin-bottom: -0.307em`) and was triplicated before.

**The shared page tabs on contents, not on scope.** A library share from an
account with no components shouldn't offer an empty Components tab — the scope
says what was shared, the array lengths say what is worth showing, and with one
non-empty kind there is no tab strip at all. The collection read also grew
components and resources: it used to select sites only, so anything else
bookmarked into a collection silently vanished from the shared view.

**`.shared-invite-mark` is doubled for the same reason `.icon-btn` is.**
`.shared-invite p` is (0,1,1) and styles bare elements, so a single class on a
`<p>` lost to it and the wordmark rendered at the body's 16px instead of 34.

**A share link's token is the whole of its authorisation.** `/api/shared/
[token]` takes no session and scopes every query by the row that token
resolves to, never by anything else in the request — so a caller can ask for a
token but cannot ask for a user's sites. Revoking is a delete of that row, so
there's no half-working state left behind, and a revoked link answers
identically to one that never existed. The public payload is deliberately
narrower than the owner's: no notes, no review flags, no hidden saves.

**`/api/share` and `/api/shared` are different paths on purpose.**
`PUBLIC_PATHS` matches by prefix, so naming the public read `/api/share/...`
would have made managing your own links public too. Anything added near these
needs the same care.

**Every Actions-facing route must be in `middleware.js`'s `PUBLIC_PATHS`.** The
runner has no session, so a callback left off that list is redirected to
/login and the job's results are thrown away with no error anywhere.

**Component crops are non-destructive.** `source_image_url` is the original
capture, `image_url` the cropped derivative, `crop_rect` the region.
Re-cropping reads the original, so cropped-out content stays recoverable.

**Every control in the results bar is `--control-h`, and they were a pixel or
two apart before that.** The size switch is a padded container around 26px
buttons, the view switch a padded container around 13px text, the sort button a
bordered box with its own padding — three independent recipes that happened to
land near 30px and read as a wobble rather than a row. They now set
`height: var(--control-h)` with `box-sizing: border-box` and let their insides
fill it. Measured at 32.00 / 32.00 / 32.00. Anything new that joins that row
takes the token rather than a padding pair.

**`.chip-filter` throws away `.chip`'s font size, and that is why a row's tags
came out at body size.** `.chip` sets 11px; `.chip-filter` resets the button
with `font: inherit`, and the shorthand clears `font-size` along with
everything else. The dashboard's strip never noticed because
`.chip-strip .chip-filter` re-declares 13px — deliberately bigger, since a
filter is a target. Any other place a chip is also a button has to say its size
out loud: `.resource-tags .chip-filter` is 11px, matching a card's chips
exactly (both 19px tall, measured).

**A `resource_type` proposal is only accepted when nothing in the list fitted.**
Asked to pick up to two types and optionally propose one, the model does both:
lawsofux.com came back tagged "Reading" — correct — plus a proposed
"reference", which is the same idea in different words and lands in the review
queue as an amber chip nobody can interpret. `block_pattern` can afford
proposals because it takes eight and is an inventory; `resource_type` answers
"what kind of thing is this", so if that already has an answer there is no gap
for a new word. Enforced in `enrichResource.js` (`tagIdsToLink.length === 0`)
*and* asked for in the prompt — the code is the guarantee, the prompt just
saves a round trip. Proposed labels are also Title Cased there, because the
model returns lowercase and the vocabulary is not.

**The resource progress bar is driven by its own request, not by a clock.**
`CaptureProgress` races a 75-second Actions job and polls for the result;
a resource has nothing to poll — the row already exists and the only
outstanding work is one text call. So `ResourceProgress` takes `done` as a
prop, estimates 8 seconds, ticks every 250ms, and wears
`.capture-status-quick` to cut the fill's 1s width transition down to 0.25s.
A Regenerate from the edit modal passes no label and so shows no bar: it has
its own button state, and a progress panel at the top of the page for a thing
you did in a modal is a jump scare.

**Resources are a third library, and the point of them is leaving Raindrop.**
A resource is a link saved for what it *does* -- an icon set, a stock library,
an AI tool -- not for how it looks. Everything else in this app assumes a
record has a screenshot worth studying; these have none, which is why they are
their own table (`resource`), their own tab, and rows rather than cards. The
feature exists because a tool that replaces 70% of a workflow replaces none of
it: without somewhere to put the non-visual saves, the owner keeps a second
bookmarking app and keeps saving to it out of habit. Deliberately absent from
the table: capture, page, palette, fonts, style_history, is_hidden.

**`resource_type` is a fifth facet and nothing else may touch it.** The other
four describe how a page is *designed*; "Mega Footer" and "Brutalist" say
nothing about Lucide. Sharing a vocabulary across the two libraries put words
in the dashboard's chip strip that no website could ever match. Each tab is
handed only its own groups (`byKind` in `app/page.js`).

**A merge is the one destructive edit here that doesn't look destructive.**
What it destroys is a *word*, which you may not notice is missing for weeks. So
it asks first, with the exact number of saves (two tags on one save are one, so
the counts on screen can't be added), and leaves an Undo that stays until you
use it, close it or leave the page.

The undo is held in the page rather than in a table, because a table for it
would want a `user_id`, RLS, a policy, a scoped query and a sweeper for rows
nobody will ever use. What it holds is two lists and they are not the same
list: `links` is everything the source tag carried, which is what goes back
onto it, and `added` is the subset that *wasn't already on the target*, which
is the only part the undo may take away again. Merging Minimal into Brutalist
and undoing it must leave a save that was genuinely both still tagged both.
That distinction is also what the first version got wrong: it upserted blind
with `ignoreDuplicates`, so a row that already carried the target left no trace
at all and could not have been restored by anything.

Every id in an undo payload comes back from the browser, so the route re-reads
each one scoped to the account before writing. Ids in a request body are
exactly where a library gets tags hung off someone else's rows.

**A facet is a "group" on screen, and `lib/tagGroups.js` is the only list of
them.** Six are built in; an account can add five (`CUSTOM_LIMIT`, hidden ones
not counted). The key (`tag.facet`) of one it made is `g_` and eight characters,
so a group can be renamed. `tag_group` holds those and any change to a built-in;
no row means unchanged. Don't hardcode a facet list again: there were about
twenty, and each new facet missed some. Pages read `groups` off `/api/tags` and
use `groupsFor` / `tagRows`; AI passes use `loadVocabulary`
(`lib/tagGroupsData.js`), whose `tagId()` is the only way an answer becomes a
tag, because it refuses a hidden group and one kept by hand.

**The New Group form asks for a name, tags, libraries and whether the AI helps.**
It asked for the question a group answers and "who fills it in" too, and the owner
froze at both. Same sixteen sites without the question: thirteen answers the same, three close
calls, so it's gone from the form; `tag_group.question` still reaches the prompt on a group
made before. Tags are typed as pills, which take a comma as well as Enter.
Text fields in `.field` state their own fill: left to the browser they are #3b3b3b
in dark, and every dialog had that.

**Hidden means filtered where tags are read, not where they're drawn.**
`visibleLinks` runs inside `attachTags` and `attachCapturesAndTags`, so cards,
shares, exports and the MCP all follow. Links are never deleted, so showing a
group again is exact. A group filled in by hand ("Only Me") is also dropped when
`shared` is passed, like notes: it's where a client's name would be. Pass
`shared: true` from anything a stranger reads. The demo seed skips every custom
group for the same reason. Search still matches a hidden group's tags.

**A built-in group can't be deleted, and Folders can't be hidden.** `page_type`
sorts a site's own pages and `medium` carries the clip tags, so prompts still
ask about a hidden built-in; only the linking stops. A tag still can't move
between groups: the group is the question the AI reads.

**A merged word is remembered in `tag_alias`,** so the AI proposing it tomorrow
gets the tag it became, and a visual sorted before the merge and saved after
still lands. Typing the word by hand takes it back. An undo restores the words,
their links, the target's own name and any earlier aliases; its `TABLES` must
list every kind a tag can be on. `visual` was missing until schema_m29, so undo
silently dropped every visual. Tested by comparing the whole library before and
after.

**Renaming a tag to a name its group has is a 409 with `conflict`,** and the
page opens the merge. It used to leave two tags with one name.

**Filling a new group in on old saves is one request at a time
(`lib/tagFill.js`).** Sixteen pictures each, forty minutes apart, at the end of
the enrich queue and only on a run with nothing else to do. Progress is a cursor
on the group, so it survives anything. A save already in the group is skipped.

**The Tags page lists groups by tab, so a shared one is under several.** A
"Shared" heading was tried and nobody looked under it. Counts are that tab's, so
every dialog that changes a tag says where else it reaches (`countsByKind`), and
Hide asks whether it means this tab (`kinds`) or all of them. The sections are dropdowns,
and the rail never scrolls inside itself: `--rail-h` lets one taller than the
window stick by its foot.

**A starter word isn't a tag until something wears it (`tag.is_starter`,
`schema_m30`).** Accounts are seeded with ~150 so the AI stays consistent, and a
new library opened showing all of them. `/api/tags` drops the unworn ones, which
is every page; the AI reads the table and still gets them. Typing one in claims
it; a rename or merge onto one absorbs it, since refusing would name a tag nobody
has seen. `lib/tagStarters.js`, and it falls back to showing them before m30.
Seeds must go through `upsertStarters`. A tag can now arrive between page loads,
so the dashboard re-reads tags on a tab change and an upload.

**An industry or a medium can be proposed too, and only where none fitted.** A
site's is `proposed_vertical` (its own field, so it doesn't compete with the one
`proposed_tag`); a visual project's industry and each image's `proposed_medium`
likewise, at most two new mediums a project, held on the candidate until the save
says which images were kept. All arrive unapproved, through `proposedTagId`. The
code drops one beside a match, and `cleanProposal` drops anything longer than a
few words. The prompt names what's already waiting, or the next save spells it
differently. It asks for a *sector*: asked for an industry, a fish shop came back
Seafood Market. An example in the prompt is also a suggestion: Uniforms, given as
one, was used on a vest that Merchandise fits.

**The prompts list tag names, not slugs (`tagging.values`).** A rename keeps the
slug, so the AI went on reading the old word and filing by it.

**The board is dragged with pointer events, not HTML5 drag.** A finger never
drags, because it has to scroll; it selects. Never more than four tiles across,
at any width, and never a full-width row: a drag only works if both ends are on
screen. `counts` on each tag is per kind, and
`tagsFor` puts that kind's number in `usage_count`: the strips used to count
every library's saves.

**The three written pages are reached by strangers and are not public.**
`SharedFooter` links to /features, /about and /faq precisely so someone without
an account has somewhere to go, and the invite panel's "See what it does"
points at /features -- but none of those paths are in `middleware.js`'s
`PUBLIC_PATHS`, so all four bounce a signed-out reader to /login. Known and
unfixed: the pages render `UtilityBar`, which assumes a session, so making them
public is not a one-line change to the list.

**The folder strip is a rendering of that facet, not a second organisation
system.** Folders were asked for, and tags are what got built: a folder here IS
a `resource_type` tag, so one resource can sit in two, the AI fills them in on
save (which is the whole premise -- hand-sorting is too slow to actually do),
and "Unsorted" is free because it means "no type tag yet". Real folders would
force a choice the library doesn't need to make, and drag-and-drop -- the
expensive part, with pointer events, touch and keyboard to get right -- buys
only re-tagging, which is one click on a chip. Collections stay the
hand-curated, cross-cutting thing and now accept resources too.

**A resource saves in two steps so the row is instant.** POST creates it from
one `fetchResourceMeta` fetch (title, favicon) and returns; the client then
calls `/api/resources/[id]/enrich`, which is text-only -- no screenshot, no
`imageToBase64`, no vision call. That second call is also the Regenerate button
in the edit modal, which is why enrichment re-fetches the page itself rather
than having the POST hand its HTML over. A rate-limited run queues on the
`resource` row and `enrich-queue.yml` drains it, in its own batch of three
beside the sites' -- a text call costs seconds against a site's forty, so
making them compete would let cheap work starve expensive work for nothing.

**Anything polymorphic needs the new `target_type`, and anything reading one
needs the new branch.** `taggable` and `collection_item` each took one more
value in `schema_m13.sql`; the expensive half was every *reader*. The
collection detail page resolved `target_type === "site" ? sites : components`,
so a resource fell into the else-branch, missed, and vanished from the
collection without an error. Favourites, the notification bell, the review
count and `RecordGrid` all needed the same treatment. Grep for
`target_type` before adding a fourth kind.

**A resource never gets the "No image" placeholder.** That placeholder means a
capture hasn't landed yet, which on a record that will never have one is a
permanent apology for a screenshot nobody asked for. In a card grid
(favourites, a collection) a resource gets `.resource-cover` -- its brand mark
on a plain field, still 16/9 so the grid keeps its rhythm. In the review queue
its row passes `hideThumb` and gets no frame at all. `ReviewRow` reads `name`
while a resource stores `title`, so the queue aliases it at the call site.

**`78em` is the `ch` trap wearing a different hat.** `.resource-summary` shipped
its first draft at `max-width: 78em`, which reads like a measure and resolves to
1014px -- **174 characters** at 13px. It only looked survivable because most
summaries wrapped before reaching it. Measured, not calculated: 38em is 494px
and 84.7 characters, with a 2-line clamp so a verbose model can't make one row
four lines tall. An `em` measure is about 2.2 characters per em in this face at
any size; multiply, don't eyeball.

**Every call to action wears the ramp as a line across its top, at the
progress bar's own thickness.** The first
answer was the whole panel: the capture bar's gradient over a dark ground at
46%, with the type inverted. It was legible -- every stop measured, all of it
clearing AA -- and it was still wrong, because the warm stops sat *behind the
sentence*, which is where the gradient is most saturated. It read as a panel
doing an impression of the loading bar rather than a panel wearing it, and it
fought the copy it was meant to frame. A band along the top edge is the same
gradient making the same point, in the shape the bar actually is. It started at
4px, which read as a hairline on a panel that wide; it is `--ramp-h` now, the
same 7px the capture bar is tall, so the two are the same object at the same
weight rather than two thicknesses of the same idea. The
panel goes back to `--surface` and the type back to `--text`, which also
retired a set of colour tokens that existed only to survive a permanently dark
panel. `.shared-invite` and `.prose-cta` share the rule, so the invitation on a
shared page and the one at the foot of a written page are recognisably the same
object.

**Doubling a class only wins the declarations you actually restate.**
`.shared-invite-mark.shared-invite-mark` was doubled to beat `.shared-invite p`
and did -- on font-size, colour, margin, every property it named. It said
nothing about `max-width`, so the paragraph rule's `34em` still applied, and
with `margin: 0` rather than `0 auto` that 1,156px box sat hard left while its
text centred inside it. The mark looked like it had a centring bug; it had an
inheritance one. When you double a class to escape a (0,1,1) rule, read what
else that rule sets.

**A resource row is one stretched link, not a clickable div.** The whole row
opens the site -- a resource has no detail page and nothing else a click could
mean, and reaching back to ~47px of title text to act on a 727px row was work
the row was asking for and not repaying. It is done with an `::after` on the
existing anchor (`.stretch-link`), so the `<a>` stays the real link:
middle-click, right-click, "open in new tab", focus order and the accessible
name are all untouched and only the hit area grows, measured 47x19 to 727x115.
The pseudo is a child of the anchor, so hovering anywhere in the row underlines
the title. Anything that must stay clickable inside -- the tag chips, the edit
and save controls -- takes `position: relative; z-index: 1` to sit over the
overlay. The cost is that the summary can no longer be mouse-selected; that is
the trade every list of links makes, and a generated blurb is not text anyone
copies.

**Clear is an action, so it stopped looking like a tag.** As a bordered pill in
the filter strip it read as one more word from the vocabulary and the eye ran
straight past it. It keeps the strip's padding and font size -- which is what
holds its baseline on the chips' line, measured identical -- and gives up
everything that made it a chip: no fill, no pill, underlined, with a hairline
after it separating the action from the vocabulary. It also drops the pill's
left inset, because a chip's *edge* belongs on the page margin and a word's
first letter does. The divider is `--border-strong`, not `--border-soft`:
#e6e6e9 on the #f7f7f8 page ground is 4% darker than what it sits on, which is
a line nobody can see rather than a delineation.

**Every count in the app wears the same pill.** The filter strip's
`.chip-count`, the shared page's `.tab-count` and now `.folder-count` -- a
number with nothing around it floats beside its label instead of belonging to
it. Inverted holders get `rgba(var(--invert-text-rgb), 0.22)`, which is the
one recipe that works on both a light and a dark holder.

**One kind, one icon, and `app/_ui/kinds.js` is the only place that says so.**
A Website is a globe in the Add menu, on the dashboard's tabs, in a shared
collection's tab strip and on the page a stranger lands on -- which stays true
only because all four read the same list, the same way the rotator and
`/features` both read `lib/features.js`. It carries three ids per kind because
three things had already named them differently and renaming them would touch
far more than it buys: `id` is the database's word and what RecordGrid keys on,
`tab` is the dashboard's state, `add` is what the save routes take.

**`--field-bg` exists because this is the one fill that has to run in opposite
directions.** A search field reads as a well against a white page and as a
raised shape against a dark one, and neither existing token survives both:
`--chip-bg` is 240 against a 247 page in light (1.03, a smudge) and
`--surface-sunken` is 13 against an 18 page in dark (1.04, near enough
invisible). The two values are picked to land on the same perceived step from
the page either way -- 1.10 light, 1.21 dark, measured. The search field and
the active tab share it, because they are the same idea: a filled holding
shape.

**The search circle is `--brand-ink`, and that is a hierarchy decision.** Add
is the action this app exists for; search is what you do between saves. Two
solid oranges in one screenful would have had them arguing over which one you
came to press, so the circle takes the wordmark's own deep purple -- still the
brand, clearly the quieter of the two, and not a disabled grey. It pairs with
`--surface` for the glyph, which inverts with it: dark circle and white mark in
light, light circle and dark mark in dark, 17.4:1 and 14.1:1. In dark mode a
filled control has no choice but to go light, which is the same flip every
solid button in the app already makes.

**The circle focuses the field; it does not submit.** Every search here filters
as you type, so a button that "ran" the search would be claiming work that had
already happened. What it does is label the field and give it a target you can
hit without aiming. It also means hiding `::-webkit-search-cancel-button`,
which WebKit draws in exactly that spot -- two controls stacked on each other
is worse than losing the native one.

**Tabs are filled pills, not an underline.** An underline marks a position in a
sequence -- "page two of this" -- and these aren't a sequence; they're three
separate libraries you switch between, so a filled shape saying "the one you're
in is held" is what's actually true. Hover darkens the label and leaves the
fill alone: a hover fill one shade off the active one is two states wearing the
same clothes. The count pill inside an active tab dropped from `--invert-bg` to
`--surface` at the same time, because the near-black holder it needed against
bare page reads as a blot inside a grey pill.

**The field, the Filters button and the circle are sized by arithmetic.** The
field and the button are both 44px; the circle is 36 with 4px around it, so it
centres without a translate that has to be re-derived every time the field's
height changes. Measured 44.00 / 44.00, and 4/4/4 on the circle.

**Search suggestions come from the library's own words, and that is the whole
design.** A site with millions of records can suggest "carousel" because
somebody's carousel is certainly in there. A personal library of 150 saves
cannot -- a suggestion that returns nothing is worse than no suggestion,
because it reads as a promise. So `SearchField`'s corpus is the tag vocabulary
first, ranked by `usage_count`, then the names of the things themselves. That
ranking is also what makes the empty-field list mean something: "popular" here
is the tags with the most saves against them, which answers "what is this
library mostly about" on the way past. The Resources tab adds domains, because
half of what a resource is remembered by is where it lives -- you look for
"figma", not for the title of the page.

**Recent searches live in `localStorage`, not in a table.** A search history is
a per-device convenience, and a table for it would want a `user_id`, RLS, a
policy and a scoped query in every route that touched it -- for a list nobody
would miss if a browser lost it. The key derives from the tab's existing view
key (`.view.` -> `.recent.`) rather than being a prop every caller has to
remember. Reads and writes are both wrapped: a blocked localStorage means no
history, not a broken search.

**Two bugs that a dropdown attached to an input will always have.** First:
choosing a row refocuses the input, focus is what opens the panel, so the panel
reopens on the row you just picked from -- `skipOpen` is a ref that swallows
exactly one focus event and clears on the next tick. Second, and worse because
it only shows up in one browser: Safari blurs the field on mousedown *without*
focusing the button, so a blur-closes-the-panel handler unmounts the row before
its own click can fire. Every button inside the field carries
`onMouseDown={(e) => e.preventDefault()}` for that reason. Neither is
theoretical; both were in the first draft.

**The search field has three states and the fill carries two of them.** At rest
it's filled and flat; hover empties the fill to `--surface` and draws a light
ring; focus keeps that and doubles the ring. Going *pale* on hover rather than
darker is the counterintuitive half and the right one -- a resting fill says
"there is something here" and clearing it says "it's yours now". The ring is a
tint of `--brand-ink`, matching the circle, and its strength is not a taste
judgment: 0.5 over the focused surface measures 3.35:1 in light and 4.52:1 in
dark, which is the floor WCAG puts under a focus indicator. Anything lighter
photographs better and stops being an indicator. It replaced a solid `--text`
ring at 17.4:1, which was an indicator and a sledgehammer. Hover has no floor
to clear, so it sits at 0.22 and is genuinely faint.

**No combobox/listbox roles on the suggestion panel.** Doing that pattern
properly needs `aria-activedescendant` pointing at options that may not contain
interactive children -- and a recent row contains a delete button. What the
panel actually is, is a search box with a set of labelled buttons under it:
reachable, correctly announced, and not claiming a richer pattern it would only
implement 80% of. Arrow keys move a highlight that is the same index the mouse
sets, so there is never a row that looks chosen and a different row that is.

**The search's result line echoes the term, because live filtering has no
moment.** There is no submit here, so "8 sites" quietly becomes a different
number while you are still looking at the box you typed into, and the grid
changes without anything saying why -- searching for "Minimal" and getting 8
when the Minimal *tag* says 12 is the case that makes it confusing rather than
merely quiet. `ResultCount` puts the term next to the count as a chip you can
lift back off, so the affordance lands where the eye already went to check the
number. It deliberately stays in the field as well: the field is where it is
still editable, and "minimal" wanting to become "minimalist" should be four
keystrokes rather than a delete and a retype.

**A dropdown's highlight is inset from the panel, not full-bleed.** A band that
runs wall to wall reads as a *section* of the panel; a rounded shape sitting
inside it reads as one item in a list, which is what you are pointing at. The
panel's own 8px padding is the inset, so the row's text still lands where it
did.

**Clear gave up the pill, so it had to give up the pill's hover.** The fill was
coming back through the one state nobody restyled -- `.chip-filter:hover:not
(.chip-selected)` ties with `.chip-clear.chip-clear` on specificity and sits
further down the file, so it won on order. The exception now lives beside the
rule it is an exception to, which is the only place it can win without a third
class. Grey ink to near-black, no fill: what an underlined word does.

**The cross-tab nudge is a pointer, not a merged result list.** Searching,
finding nothing, and concluding you never saved it is the worst failure this
app has -- it breaks the only promise it makes -- and the likeliest cause is
that the thing is one tab over. So an empty result asks `/api/search-counts`
and offers "3 resources match ->", which switches tab and carries the query.
What it is *not* is one blended list: the three tabs are three ways of looking
(screenshots you scan, crops you compare, rows you read), so a single list has
to pick one shape and two thirds of the results arrive in the wrong one. It
also only appears at zero -- with results on screen you are not lost, and a
line under every search saying where else you could have looked is wallpaper
inside a week.

**The counts have to agree with the tab they point at, so sites reuse the
RPC.** `search_sites` covers a full-text vector plus tag labels plus
discovered-page labels; no `ilike` over columns would reproduce that, and a
nudge promising 3 that lands on 0 is worse than no nudge. Components and
resources filter in the browser, so the route mirrors their predicate:
the text columns via one `or`, then tag labels through `taggable`, then a
single **scoped** read over the union -- ids reached through `taggable` carry
no `user_id` of their own, so they are checked against the table rather than
trusted because the tag they hang off belongs to the right person. A search
string also gets double-quoted before it goes into an `or` filter, which is
comma and parenthesis delimited and would otherwise read a query containing
either as syntax.

**"Nothing here yet" and "nothing matches" are different answers, and the
difference is whether you asked a question.** LibraryBrowser keyed them on
`items.length` instead, which was correct for components and wrong for sites:
sites search on the *server*, so `items` IS the result, and a search that found
nothing rendered "Start your library. Paste any URL" -- the one message
guaranteed to be wrong, since you were looking for something you knew was in
there. It keys on a `searching` flag now (a query or a tag filter), not on how
many rows came back.

**And neither answer exists before the first fetch returns.** The dashboard
mounts a tab fresh every time you switch to it, so its list starts as `[]`
every time, and that empty array was rendered as an empty library: switch
from Resources back to Websites and a library of 44 saves said "Start your
library" and "0 sites" until the fetch landed, half a second to several. On
the demo that reads as a product that lost everything. Each tab now holds a
`loaded` flag that only a successful response sets -- a failed fetch leaves it
loading and the poll asks again, rather than reporting a library it never
read -- and LibraryBrowser shows `LibrarySkeleton` and "Loading sites…" until
then. The skeleton is built from the real containers (`.card`, `.row-item`,
`.headline-item`, `.resource-row`) for whichever view you are in, so nothing
moves when the rows arrive. Its marks take `--field-bg` on bare page and
`--surface-sunken` inside a card: either one alone vanished in dark mode in
the other place. The Websites tab's first load also skips the 300ms search
debounce, which was being added to every switch. Verified on /demo across six
switches with a DOM observer: the skeleton every time, the empty panel and
"0 sites" never.

**A handoff between tabs lives in the parent, because the receiving tab hasn't
mounted.** The dashboard renders one tab at a time, so "search resources for
this instead" has nowhere to put the query except `page.js`. It's cleared the
moment the receiving tab takes it -- otherwise coming back to that tab a week
later re-runs a search you have long moved on from.

**Folders and the controls that act on them share one line.** Stacked, the
view switch and sort button sat on the count's row -- which is a caption, not a
control bar -- and put two bands of chrome between the search box and the first
result. The strip takes the room and fades at whichever edge still has folders
past it; the controls are pushed right by `margin-left: auto` rather than by
the strip's `flex: 1`, so they stay right in the one case the strip isn't
rendered at all, a library whose resources are none of them filed yet. A folder
also took `--control-h` at the same time: three recipes landing near the same
number is the wobble that token exists to stop, and a strip sitting 3px proud
of the controls beside it is that fault in a new place. Measured 32.00 across
all four.

**`useEdgeFade` is a hook because two strips do this now**, and the classes are
`.strip-fade-left` / `.strip-fade-right` rather than named after the chip strip
that first needed them. Its `watch` argument is what changes a strip's
*contents* without changing its box -- adding a folder to a strip that was
already full changes `scrollWidth` and nothing else, so the ResizeObserver
never fires. Each caller passes a fixed-length list of numbers, which is what
React needs.

**A search that found nothing gets the grey panel, not a grey sentence.** One
line of type floating where the grid had been reads as a page that failed
rather than as an answer, and it gave the cross-tab nudge nowhere to sit that
looked deliberate. `NoMatches` reuses `.empty-state` a size down
(`.empty-state-search`: no min-height, smaller headline) because this is a dead
end you back out of in a second, not the first thing a new account ever sees.
The headline names the term, since by the time you have read "nothing matches"
your eye has left the search box and the word is the thing you are about to
doubt.

**A list row's picture sets its height, and the two numbers are a pair.** The
thumb was a fixed 140px against a body that ran taller, so every row carried a
band of dead space under the picture -- 12px of padding at the top and thirty
at the bottom. `--row-thumb-w` (180) gives a 101.25px picture and
`--row-body-min` (100) sits just under it, so the picture is the tallest thing
in the row whatever the record holds, including one with no summary and no
tags. Change either and check the other. The review queue's rows take the same
`--row-thumb-w` rather than a number of their own: the queue and the library
are showing the same save, and at 120 against 180 they looked like two
different things. Measured 180 x 101.25 in both, with 13px of padding above,
below and outside. The chips are pushed to the foot of
the body with `margin-top: auto`, so their bottom edge lands on the picture's
rather than wherever the summary stopped -- measured 0.0px apart.

Refined undid that for weeks: its `.card-tags` inset is (0,3,0) and outweighed the
row's own rule, so chips sat 14px in and 14px up. Refined restates the row's now.
24 + 8 + two 18px lines + chips leaves 14.3 above the chips, the widest gap in the
row. At 640px and under the row is a grid: picture, title and controls, then the
sentence and wrapped tags across it. Below 520 the tabs drop their icons, because
four of them ran the page off a phone.

**Letting the thumb stretch and take its width from its height is a trap.** It
reads better in the source and it was the first attempt: `align-self: stretch`,
`width: auto`, `aspect-ratio: 16/9`. A flex line's cross size comes from its
items' *hypothetical* sizes, and a thumb with `width: auto` has the size of its
content -- which is a full-page screenshot. Every row came out 180px tall. A
definite width and `align-self: flex-start` is the only version where the
aspect ratio decides the height.

**`.visit` is `.icon-btn`'s geometry by hand, and it has to stay that way.** It
was a 28px circle sitting in a row beside two 32px rounded squares, which is
what made the three of them read as three unrelated controls rather than one
set. It is not literally `.icon-btn` because it is an anchor carrying its own
layout hooks (`margin-left: auto` in a headline row), so the box is duplicated
-- if one changes, both do. Its glyph was also the literal `↗` character, a
different weight and size to every lucide icon next to it; it is
`ArrowUpRight` now, in all three views.

**A headline strip is a link, like a resource row.** Same `.stretch-link`
overlay, and for the same reason: the row is 1,900px wide and the title was
~80px of it. The difference is where it goes -- a resource row opens the site
because a resource *is* a URL, while a site or component opens its detail page,
and the arrow beside it still goes out to the live site. Anything in a
stretched row that is its own link has to lift over the overlay, which is what
`.headline-item .visit` and `.headline-item .save-actions` are doing.

**Three controls in a row need one gap, not two.** `SaveActions` and `.visit`
were siblings of `.row-item`, so they inherited its 14px between the bookmark
and the arrow while the heart and bookmark sat 4px apart -- a pair and a stray,
which is what "these feel disjointed" looks like taken apart. They share a
`.row-actions` container now. Measured 4.0 / 4.0.

**An arrow at the same nominal size as a heart reads smaller.** `ArrowUpRight`
is a diagonal across its box, so most of the box is empty; the heart and
bookmark fill theirs. It is 17px against their 15 wherever the three appear
together, which is cards, list rows and headline strips. The labelled
`.visit-btn` on a detail page keeps 15, because there it is sized against the
words beside it, not against other icons.

**The list and headline views of one tab have to agree, because switching is
when you can see them disagree.** A resource row was padded 8px at the sides
against the headline row's 10, and both put the title at 44px from the edge --
so the *avatar* jumped two pixels while the name it belongs to stayed still.
Same padding, same 8px radius and the same inset divider now.

**A badge beside a title is aligned by giving the title the badge's line box.**
A 24px badge and a 17.5px run of 15px text, both starting at the top of a row
with `align-items: flex-start`, put the badge's centre 3.25px below the
title's. That is the measurement, and 3.25px of negative margin would have been
the wrong fix: it dies the next time either the badge or the type changes size.
`.resource-head` takes `line-height: var(--favicon-size)` instead, so the first
line's box and the badge are the same height and share a middle by
construction, whatever is set inside it. Headlines never had the problem
because a single-line row can just centre everything. Measured 0.00 in
headlines and 0.25 in the list, the quarter being sub-pixel text metrics.

**`.headline-item .favicon` was nudging the artwork, not the badge.** It set
`margin-right: 2px` on the image *inside* a centred, clipped 24px circle, so
the mark sat 1px left of centre in headlines and centred in the list view --
switching views moved the artwork inside its own frame. The 2px was trying to
be space after the badge, which is the row's `gap` and always was. Gone.

**A headline row is inset by the gap it already has inside it.** The strip's
side padding was 4px against a 10px gap between the favicon and the title, so
the mark sat almost against the edge of a hover fill that ran wall to wall --
which read as a band the row happened to be inside rather than as the row
itself. Both numbers are 10 now, and the fill has an 8px radius so the thing
under the pointer has edges. The divider had to stop being a `border-bottom`
to survive that: a rule running the full width crosses the corner a rounded
fill has just turned, so it is an `::after` inset to the same 10px, and the
last row in a list doesn't draw one because the end of the list is already the
end of the list.

**Every tick in the review queue is `.select-box`, the select-all included.**
The header's was a bare `<input type="checkbox">` at the browser's own 13px,
sitting at the top of a column of 16s -- a different control rather than the
same one doing more. Both are 18 now, and "Select all" went from 13px to the
15px of the heading it sits beside, because a label and the thing it labels
reading at two sizes is what made the pair look assembled rather than written.

**The FAQ's chevron is a control, so it looks like one.** A bare 16px chevron
at the end of a 20px question read as punctuation. It is a 36px white rounded
square, the same family as the library's icon buttons, filled at rest rather
than on hover -- unlike an icon button in a dense row, it is the only control
on the line and has nothing to stay out of the way of. The icon turns, not the
holder. The row's padding came down from 18 to 14 to absorb the taller holder,
and the two-column cap alignment was re-measured after (see above).

**A written page's aside carries a heading and nothing else.** The section
notes were a second voice explaining what "Saving" meant to a reader who had
already read four questions about saving, and the About page's were doing the
same. `.prose-aside-note` is gone from the stylesheet with them. The features
page keeps a line under each group heading, which is a different job: it
introduces cards that are otherwise a grid of names.

**A written page's title needed room it wasn't taking.** `.prose-head` opened
at 8px on top of `.page`'s 24, so a 52px title started 32px under the bar and
read as though it had been pushed against it. It is 40 now, 64 in total. The
library's own `.page-hero` is untouched: a dashboard has a grid under the fold
to get to, and a written page has nothing above it but its own name.

**The free tier's refusal has two meanings and they want opposite answers.**
Google names the quota it is enforcing, and `GenerateRequestsPerMinute` is a
busy moment worth coming back for in two minutes while
`GenerateRequestsPerDayPerProjectPerModel` is the budget being gone until
midnight Pacific. Every ladder here topped out at an hour and gave up after
eight tries, which is about four hours -- so a site queued at 9pm against an
exhausted day was marked `failed` by 1am, having spent all eight attempts
inside the window it was waiting for. For one save a day that never showed.
For an import spanning three days it would have lost most of the library's
tags, silently, overnight.

`callGemini` now sets `quotaExhausted` on the error when the LAST model also
refuses on a per-day quota -- meaning there is no allowance left anywhere on
the key -- and `lib/retrySchedule.js` turns that into a wait until the reset
instead of a wait of an hour. The attempt still counts, because eight of these
is eight days and a thing that has not worked in eight days is not going to.
What changed is that the eight tries are spread across the thing being waited
for rather than spent in the first evening of it.

That ladder is one file now. It was three copies of the same numbers with a
comment on each saying the other two had to match, which is how copies drift.

**One marker says the day is spent, so ninety sites don't each discover it.**
`app_state.gemini_exhausted_until`, read at the top of `runEnrichment`,
`runResourceEnrichment` and the analyze callback. Without it a hundred
imported sites each walk all three models, get three 429s, and re-queue --
every fifteen minutes, all night, for a fact one row already knew. With it the
cost is one read and the row keeps its place in the line, because deferring is
deliberately NOT an attempt: nothing was attempted.

The reset is computed through `Intl` in `America/Los_Angeles` rather than from
an offset, because the offset changes twice a year and a hardcoded one is
wrong for half of it, plus five minutes -- asking at 00:00:00 exactly is asking
at the one instant the counter is most likely to still be rolling over.

Every function in `lib/quotaState.js` fails open, and that is load-bearing: a
marker that cannot be read must never be the reason work doesn't happen. Before
`schema_m18` is applied the table 404s, the read returns null, and the app
behaves exactly as it did before.

**`app_state` has no `user_id`, and it is the one table that shouldn't.** The
Gemini pool belongs to the deployment, not to an account, so "today's budget is
gone" is true for everyone at once. RLS is on with no policies granted, which
makes the service role the only thing that can read it -- every route in this
app and nothing in a browser. A new table holding *user* data still needs the
`user_id`, the RLS and the scoped query in every route.

**Captures are queued now too, and not because they are expensive.** A capture
is free runner minutes on a public repo; what cannot be done a hundred times
at once is the part `/api/sites` does *before* dispatching -- a page fetch, a
favicon resolution and a shape measurement, per link, inside one HTTP request.
So a bulk import stores a URL and a domain and nothing else, and
`/api/capture-queue` does all the per-link work at the moment it dispatches.

Eight per run against enrichment's three, because the two queues ration
different things: eight page fetches spend seconds, three enrichments spend
three of twenty daily requests. Eight every fifteen minutes is thirty an hour,
so a hundred bookmarks are all photographed inside four hours while never
putting more into GitHub's queue than it runs at once. It drains from the same
scheduled workflow as the Gemini queues but through its own request and with
`if: always()`, since a busy free tier failing that step is the most likely
state during an import and is no reason to stop taking screenshots.

**Both drains stop starting work at 45 seconds, and the reason is the budget
rather than tidiness.** The route dies at 60. Three site enrichments are three
model calls of unknown latency, so the third was being started at second 50 and
killed at second 60 -- the worst possible outcome, because the Gemini request
had already been *spent* and the write recording it had not happened. The site
stayed queued and spent another one on the next run: one a day became two a day
for the same site, out of twenty. Stopping early costs a fifteen-minute delay
and nothing else.

**Importing a bookmarking app is a feature because a tool that replaces 70% of
a workflow replaces none of it.** The same reasoning that made resources their
own table: a hundred links sitting in Raindrop are a hundred reasons to keep
opening Raindrop. `/import` reads Raindrop CSV, Netscape bookmark HTML and a
plain list of URLs, because which of those you have depends on a menu you
clicked a week ago, and asking someone to go back and re-export is asking them
to do the computer's job.

It parses in two places on purpose. `lib/importLinks.js` runs in the browser so
the preview is instant, and `/api/import` runs the same function again on the
same text, because a list of links posted from a page is a list of links from
the outside world. The CSV reader is RFC 4180 rather than a split on commas:
a bookmark's note is free text and routinely contains both commas and
newlines, so splitting turns one row into four and loses the URL off the end of
three of them.

**Folders are what makes the websites/resources decision tractable.** Nothing
guesses which pile a link belongs in, and no model is asked: an export already
knows that one folder is inspiration and another is tools, so the preview lists
the folders with counts and you bring them across a pile at a time. Raindrop's
folders are *not* turned into `resource_type` tags -- the AI fills those, which
is the premise, and seeding them from someone else's filing would put a hundred
unapproved words in the vocabulary on day one.

**Two progress bars, not one percentage, and that is the whole status design.**
A hundred websites is two hundred model calls against a tier that allows sixty
a day, so "how long until this is done" has no honest answer. What it does have
is two answers: screenshots cost free runner minutes and finish in hours, tags
cost the scarce thing and finish when the quota lets them. One bar averaging
those is wrong about both. Keeping them apart is what lets the panel say "all
your screenshots are in, tagging resumes at 12:05 AM" instead of "61%".

The import bar does not pulse, unlike the capture bar it is otherwise a copy
of. The capture bar animates because it is describing a minute you are
watching; this one describes three days you are not, and a stripe sliding under
an unmoving fill would be claiming activity it cannot vouch for.

**`capture_state` is read in `attachCapturesAndTags`, not in the select above
it.** One of the two list paths is an RPC -- `search_sites` returns a fixed
column list defined in SQL -- so a column added to the plain query would be
present on the dashboard and missing from search results, and a card would
describe itself differently depending on how you arrived at it. One more query
on the same id set, in parallel with two already running.

It exists because a queued site has no captures, and "no captures" already
meant "capturing right now". After importing a hundred bookmarks most of the
grid is queued for a few hours, and ninety cards all claiming to be capturing
*now* is a promise nothing is going to keep, at ninety times the volume. The
label is "Waiting its turn" for those.

**The import button is the solid dark one, not the orange one.** `--accent-solid`
is rationed precisely so two of them never end up on one screen arguing over
which one you came to press, and Add is in the bar two inches above it. Same
recipe as the review queue's bulk bar, a size up, because there it is one
control among several and here it is the only thing on the page you can press.
Worth knowing: `.primary` is not a global class. Every place that uses it
styles it through its own container, so a new button wearing it alone renders
at the browser's default -- 2px outset, 21px tall, which is what this one did
first.

**Components and visuals import too, and both stop a few ahead of you.**
Websites and resources finish on their own; these two end at a step only the
owner can take -- drawing a crop, picking images -- and until then the work
sits in the free 1 GB bucket: a component capture is two full-page
screenshots, an unpicked visuals project up to forty full-size candidates. So
`lib/importAhead.js` sets `CROP_AHEAD` (12) and `PICK_AHEAD` (5), and the
queues prepare that many and wait. The import page and the crop list say
which reason a number isn't moving -- "being captured" or "waiting until you
crop" -- because those are different news.

`schema_m23` gives `component_capture` the site's queue columns plus
`imported_at` and `cropped_at`, and `visual_project` `imported_at` and an
`extract_*` pair; `state` gains 'queued'. Component captures drain from
`/api/capture-queue` after the sites, inside the same eight. Visuals take two
steps on two queues, because they ration two things: `/api/visuals-import-queue`
reads the page (storage, no AI) and hands it to `/api/visuals-queue` with
`ai_state = 'queued'`, where `selectProject(..., { queue: true })` sorts it on
the shared ladder -- a busy or spent free tier re-queues rather than settling
for the heuristic piles, since nobody is watching. Every sort write is guarded
on `state = 'picking'`, because the owner can save mid-sort.

Only *imported* captures appear in the Components tab's "Ready to crop" list.
Captures from the Add menu were never marked cropped, so listing every
uncropped one would resurrect every page anyone ever cropped from. Discard
deletes the row and its files, which is safe only because an imported,
uncropped capture is referenced by nothing. A queued visuals project opened
early is simply read on the spot.

**A `<ul>` that is a flex column loses its bullets.** Flex items are blockified
and the markers go with it, except the first one survived, which reads as a
stray bullet rather than as a list. Use block flow and `li + li { margin-top }`
for the gap.

**The second exception to `capture.js` being off limits, 2026-10-20.** A page
with a strict Content-Security-Policy made `page.addStyleTag` throw, and the
throw escaped `captureOne` -- so the run that had already loaded the page
perfectly produced no screenshot at all. highalpha.com died this way three
times in one evening.

The CSP was not High Alpha's. The page embeds **fourteen background Vimeo
players**, and `player.vimeo.com` sends `default-src 'self'; style-src 'self'
https://f.vimeocdn.com`. Nothing in the main document says a word about CSP,
which is why the cause is invisible from a `curl -I`: the header has to be
watched across every response the page makes, frames included.

Two lines, both verified rather than reasoned about. `bypassCSP: true` on the
context is Playwright's own option for this, and against a local server sending
that exact directive the before/after is unambiguous: without it `addStyleTag`
throws the identical message the runner logged, with it the style injects and
applies. And `addStyleTag` is wrapped in try/catch, because freezing the
animations and hiding the banners is an improvement to the picture and never a
condition of getting one -- the same rule `screenshotParts.js` follows. The
local test proved the important half of that: **the screenshot was always
possible**, 5,885 bytes of it, in the run where the style was refused. The only
reason a capture was lost is that the throw skipped it.

Patched `capture.js` against the live site: 1440x2713 desktop and 390x2948
mobile, whole page, footer included.

**A failed capture now says why, and the reason was never missing -- only
unpublished.** `capture.js` prints it, the shell tees it into `capture.log`,
and `deliver-capture.js` read that file for heights and nothing else. So the
one sentence explaining a failure lived in a GitHub Actions log that the person
who saved the link has no link to, while the app said "That page couldn't be
captured" and offered a Dismiss button.

`schema_m19` adds `capture_error` to `site` and `component_capture`. The
runner sends the raw message; `lib/captureFailure.js` turns it into English at
render time. Raw in the column on purpose, for two reasons: the wording can be
improved without a workflow run, and a cause nobody has written a sentence for
yet still arrives legible instead of being flattened into "the capture failed",
which is the sentence the whole file exists to stop the app saying.

It is written on every run, not only failing ones, so the column describes the
latest attempt rather than the worst one the row has ever had.

**A site whose run produced nothing used to leave no trace whatsoever.** No
capture rows, no error, and `insert([])` on an empty array, so the callback
reported success over a run that delivered nothing. The card then said
"Capturing" for ever, because "no capture rows" is also exactly what a run
still in progress looks like -- the one state this app had already learned to
distinguish for *half*-delivered captures and never for empty ones. The
callback records the reason now, the card says "Capture failed", and the site's
own page carries the sentence with Re-capture directly above it.

**A share link showed the library and not the app, and the cards were the
whole of it.** Every site card on a shared page pointed at `site.url`, so a
stranger browsing someone's library went straight out to the live site and
never saw a single thing this app had worked out: the palette weighted by
painted area, the typefaces identified from their letterforms, the captures it
has kept, the pages it found. All of it was already in the database and none of
it was ever on screen. What a reader saw was a grid of screenshots, which reads
as a mood board rather than as software.

A site card now opens `/share/[token]/site/[id]` and the arrow beside it still
goes out to the live site, which is exactly what the owner's own dashboard
does. Components and resources keep both links pointing outward, because
neither has a page of its own to open -- a resource IS a URL, and that decision
stands.

**That page is its own file rather than a `readOnly` flag on the owner's.** The
owner's detail page is 654 lines holding nine pieces of mutable state, a name
input, an inline summary editor, four tag comboboxes, Re-capture, Regenerate,
Delete and a danger panel. Threading a flag through all of that leaves the
controls one missed condition away from a stranger, and the condition that gets
missed is never the one you thought about. The shared page has no mutating call
in it at all, which is the same rule the shared list already followed and the
only version of this that can be checked by reading rather than by testing.
What is left are controls that act on what you are looking at instead of on the
record: the viewport switch, the capture timeline, expanding the screenshot.

Two shared components did need a read-only mode, and both got the narrow kind.
`SiteStyle` takes `readOnly`, which drops the analyze button and its error line
and keeps the date, because when a reading was taken is part of the reading.
`DiscoveredPages` already guarded Re-read on `onRefresh` being passed; Promote
now guards on `onPromote` the same way. Neither route would answer a stranger
anyway -- both demand a session -- so this is the second lock, not the only
one. A control that cannot work still has no business being on screen.

**`lib/shareScope.js` exists because two pages now read through a token.** The
token is the whole of the authorisation for a share link, so what it may reach
is the only thing standing between a URL and someone's library, and two copies
of that rule are two chances for one of them to end up looser. `resolveShare`
turns a token into a row and an owner name; `shareReachesSite` answers whether
a scope reaches one site. The list route was moved onto the first of those at
the same time, so there is one answer rather than two that agree today.

Three things in there are load-bearing. A components, resources or folder link
reaches **no** sites at all, so those 404 before any row is read. A collection
link is scoped twice over -- the collection has to be the owner's *and* the
site has to actually be in it -- because checking only the first lets one
collection link reach the whole library. And `is_hidden` is filtered on the
single read as well as on the list, or a save hidden from the grid would be
unreachable by scrolling and reachable by typing its id.

Verified against the live database rather than reasoned about: a library and a
sites token answer 200 for a site, components / resources / folder / a
collection that does not contain it all answer 404, a bad token and a
non-existent id answer 404, and a site flipped to hidden answers 404 and
returns to 200 when it is flipped back. Out of scope and revoked are
deliberately the same answer, or anyone holding one link could work out which
ids exist behind it.

**The public payload is narrower than the owner's, and the stripping is done in
the route rather than left to a helper.** `attachCapturesAndTags` carries
`capture_state` and `capture_error` onto every row for the owner's own grid,
which is right there and wrong here, so both come off explicitly. Also absent,
each for its own reason: notes are private by definition, `needs_review` says
what the owner has not got round to, `is_favorite` is an opinion rather than a
fact about the site, and `enrichment_state` is queue internals a reader cannot
act on. Letting a shared helper decide what a stranger sees is how a column
leaks the next time one is added.

**The three written pages are public now, and the chrome was always the reason
they were not.** `/features`, `/about` and `/faq` are linked from the shared
footer and from the invite panel precisely so someone without an account has
somewhere to go, and all three bounced them to `/login`. Adding them to
`PUBLIC_PATHS` was never the fix on its own: they render `UtilityBar`, which
carries the review bell, the Add menu and the account menu, and `SiteFooter`,
which is four links that all bounce a stranger as well.

`app/_ui/ProseShell.js` is a server component that reads the session and picks
the chrome -- the utility bar and the site footer for an account holder, the
public bar and the shared footer for everyone else. It is a server component
because the alternative is asking the browser afterwards, which means a
signed-in reader watches "Create Your Own" sit in their own bar for a moment
before it is replaced. It is reached through a one-line `layout.js` in each of
the three folders rather than imported by each page, so the pages stay what
they are, which is prose.

**`PublicBar` is one component because three surfaces now show it.** The shared
list, a shared save and the written pages signed out. It was previously inline
in the share page; a second and third copy is how the mark ends up at a
different size on the one page most strangers see, which is the bug `Wordmark`
was extracted to stop.

**The case study is a page in the app, not a document somewhere else.** It is
the one page written *about* the project rather than for the people using it,
and it lives at `/case-study` for the reasons everything else here does: the
thing it describes is two clicks away, it deploys with the rest, and it costs
nothing. It takes the prose layout whole -- the same 4+8 rows, the same sticky
aside headings, the same closing panel wearing the capture bar's ramp -- and
adds only three shapes a case study needs and the written pages do not: a line
of facts under the title, figures given a shape of their own, and a
before/after pair of tag chips. A first version was built as a standalone HTML
page with the tokens copied into it, which is a worse idea the moment a token
changes.

`.case-chips .chip` restates its font size, for exactly the reason
`.resource-tags .chip-filter` does: `.chip` sets 11px, which is right on a card
and far too small beside 20px prose.

**The case study closes on /demo, and it used to close on a share link.**
The share token lived in `NEXT_PUBLIC_SHOWCASE_SHARE` so it would stay out of a
public repo's history, which was right -- but the variable was never set on
Vercel, so the panel never rendered in production, and a share page shows the
library without the product. /demo is the real app, needs no token, and is the
link the portfolio uses everywhere else, so the panel now always renders and
the variable is gone. `portfolio/case-study.md` used to carry the raw share
URL; it points at /demo too. That token is still in git history, so if it ever
needs to stop working, revoke the link from the share modal.

**The shared footer carries a fourth link now, and it is labelled for the
reader.** "How it was built" rather than "Case Study": someone who followed a
share link wants to know how the thing works, and the other phrase is aimed at
an audience of recruiters who are not the ones holding the link. Same rule as
the rest of that footer -- nothing in a shared page's chrome may assume
knowledge the reader does not have.

**`/demo` is the real app on a read-only pass, and the first version was the
share page.** A share link shows a grid; what makes this read as a product is
the menu, the search, the filters, the view switches and a site's own page, and
rebuilding those read-only would have meant threading a flag through all of it
-- the thing the shared site page was written as its own file to avoid. So
`/demo` hands out a signed, httpOnly pass (`lib/demo.js`) that `currentUser()`
resolves to `DEMO_USER_ID` when there is no real session, and middleware.js
refuses every non-GET API call from it with `{ error, demo: true }` and a 403.
One rule at the door covers the thirty-nine routes that write, and the fortieth.

It is deliberately not a Supabase login for the demo account. `resource` and
`share` have owner policies under RLS, so a real session handed to strangers
would let anyone with the anon key edit those rows through the REST API,
around the app. A pass only this server can check has nothing to go around.
Verified: a forged pass redirects to /login and 401s on the API.

The demo account is a copy, filled by `node scripts/seed-demo.js --write`
(dry run without the flag): the showcase owner's visible sites, captures,
pages, components, resources, visuals, approved tags and collections, with
notes, favourites, review flags and queue state stripped. Uploads from a
computer stay out, and so does any domain in `DEMO_SKIP_DOMAINS` (`.env.local`):
a public portfolio link is not the place for every save. It is a snapshot --
re-run it after a cleanup, and read its warnings, which name any staged Add
left with nothing to replay. It pages every
read, because Supabase stops at 1,000 rows without saying so and the first dry
run reported exactly 1,000 pages out of 1,272.

Files are shared by URL, not copied, so deleting a site or a visual in the
owner's library used to pull the picture out of the demo. Deletes go through
`removeUnshared` (`lib/storage.js`): rows first, then only the files no other
row names, and nothing at all if that check fails.

Add is staged (`DemoAdd.js`), one replayed save per kind in `DEMO_SAVES`: Ramp,
a Stripe pricing block, Lucide, and Wolff Olins' Uber page. Visuals go to the
real picker (`/visuals/projects/[id]`), which replays the wait and then works:
ticks are kept in the browser (`specimen.demo.picks`) and the board shows the
ticked ones. A library keeps only what was picked, so the rest can't be copied
from it: `scripts/demo-picker.json` is one real extraction and AI sort of that
page, images under `demo/` in Storage, and the seed makes a row for all ten. Each replays a row the seed has to contain. The component one
outlived its row: it was a ramp.com block no longer in the library, so the bar
ran, said saved, and nothing arrived. The URL is locked, Ramp is held out of the grid until Submit, and the dashboard plays a
twelve-second bar before the card lands. A real save from strangers would spend
the owner's twenty-a-day Gemini budget, and every screenshot and tag the staged
one opens is real output. The tour is the only place that says any of this:
the welcome card that changes aren't saved, the last one that the save is
staged and sped up. Every field, progress bar and confirmation uses the real
app's words, and Add can be pressed again and replays. It used to be said on
every control (a note under the field, a disclaimer in the bar, a banner, a
"that was the demo's one save" card) and the owner's rule is that a line which
isn't in the real app doesn't belong in the demo. `DemoNotice` wraps `fetch` and shows the
refusal whenever a click is refused, because many controls answer a failed
write by quietly reverting, which in a demo reads as broken. The menu drops
Share and Your Name and has no Sign Out, Create Your Own or Exit. This is a portfolio link, not a
funnel: the owner does not want strangers signing up, and nowhere to go from a
demo but away is what a close tab is for.

**A real session ends the demo, in the browser as well as on the server.** The
pass already lost to a session in `currentUser()`, but `kivli_demo` -- the flag
cookie the browser reads to choose the Add, banner and menu -- did not, so an
owner whose browser had once opened /demo saw the demo's interface over their
own library, with no way out now that Exit Demo is gone. Middleware deletes
both cookies on any request from a signed-in user (so signing in is the way
out), and `/demo` itself redirects a signed-in visitor home without issuing a
pass. The signed-in half is only verified by reading: it needs a real session
and the demo has none to borrow.

**Demo page views are filed under `/demo`, because otherwise they are the
owner's.** A demo visitor and the owner both browse `/`, so Vercel Web Analytics
alone could not answer "has anyone used the demo link". `app/_ui/SiteAnalytics.js`
rewrites the path in `beforeSend` when the browser carries the `kivli_demo` flag:
`/` becomes `/demo`, `/sites/abc` becomes `/demo/sites/abc`. Filter on paths
starting `/demo`. `/demo` itself is a redirect route and renders nothing, so it
never records a view of its own; the landing on `/` is what gets counted, with
the original referrer intact. Middleware's matcher excludes `_vercel`, or a
signed-out visitor's beacon is redirected to /login and never counted. The
dashboard toggle (Analytics -> Enable) has to be on as well, and nothing is
recorded before it was: there is no way to see visits from before 2026-11-03.

**Clarity records the demo and nothing else.** `app/_ui/DemoClarity.js` loads it
only for a browser carrying the demo flag, never on localhost, /login,
/reset-password, /oauth or a share link, and never for an automated browser. A
recording can't follow someone into an account: sign-in is a full page load
(`window.location.href`, not `router.push`) and middleware clears the flag, so
anything that makes sign-in a client-side navigation has to stop Clarity first.
`?notrack` opts a browser out. `CLARITY_ID` empty means it never loads.

**The demo opens with a tour, hand-built like everything else.**
`app/_ui/DemoTour.js` walks a first-time visitor through seven stops on the
dashboard (welcome, tabs, search, tags, a save, the menu, Add) and ends by
opening Add, the one thing the demo stages for real. It shows once per browser
(`specimen.demo.tour`, set on finish *and* skip), and "Take the Tour" in the
menu replays it, going home first since every stop is on the dashboard. Stops
find their element by a `data-tour` hook; one that never appears within four
seconds is passed over, so an empty strip or a failed load can't leave the
spotlight pointing at nothing. The Add stop drops out once Ramp is saved.

Three things in it were wrong first. The spotlight is one box with a
`200vmax` spread shadow, and **a box with no area paints no shadow**, so the
resting spot behind the centred welcome card is 4px, not 0: at zero the whole
dim vanished. Its box is a plain `{top, left, width, height}`, not a DOMRect,
so anything reading `.bottom` gets undefined and every comparison goes false;
`placeCard` derives the bottom itself. And the viewport size has to be state
read in the frame loop, or resizing the window leaves the card where the old
centre was. Verifying any of this needs the Browser pane *shown*: a hidden
pane hands back stale frames, and the dim looked absent for three rounds of
screenshots that were simply old.

**The app's design is `app/variants/refined.css`, not `globals.css` alone.**
No `kivli_variant` cookie means Refined: the boot script stamps
`<html data-variant="refined">` before paint, like the theme, rather than the
root layout reading `cookies()`, which would have made every page dynamic. So a
style change to the live app usually belongs in `refined.css`, under
`:root[data-variant="refined"]` -- an edit to `globals.css` alone may be
overridden there, and also changes the Original, which is meant to stay frozen.

Two earlier designs stay reachable for documentation and the case study:
`/demo-original` (the app as it shipped before the redesign) and
`/demo-elevated` (the ambitious exploration Refined borrowed from). The
Original is the *absence* of the attribute -- "original" is stamped as nothing
-- so no variant rule can match it and `globals.css` renders alone; that, not
care, is what keeps it untouched. `/demo` clears the cookie, so the LinkedIn
link is always the current design. All three comparison routes go through
`lib/demoEntry.js`.

Verified by fingerprint rather than by eye, twice: the computed style and box
of every element on the dashboard, a site page, a collection and Manage Tags,
hashed before any variant existed, after Elevated and Refined were added, and
again after Refined became the default. Identical every time (the Wayback link
is excluded, because archive.org answers differently between loads).

**Refined took four things from Elevated after both were used side by side,
and left the rest.** Capsule buttons with filled-grey secondaries; the site
page's shaded side panel with filled fields and a 24px tag-remove target, in a
narrower `clamp(380px, 28vw, 440px)` column that scrolls with the page; the
viewer's Desktop / Mobile on the same row as the capture's date and Wayback
link; and a sticky search row -- the search field and Filters only, under the
bar, with the tabs keeping their own row above because they are the app's top
level. A second pass took Elevated's palette (near-black page, small even
steps above it, `--stage` under every screenshot), its type hierarchy (Figtree
800 on every page title and on the site's name, quiet 13px panel labels, 24px
band headings), its filter modal (no rule under the title) and plain counts in
the chip and folder strips -- which overrides "every count wears the same pill"
below for Refined; the Original keeps the pills. Rejected: borderless cards,
the bar without a band, the tabbed sticky inspector, the heavier shadows. Destructive buttons keep their red tint in
every container; Elevated's Delete Collection went grey because
`.detail-actions button` caught it, which is why the Refined rule says
`:not(.danger-btn)`.

**The side panel's button rule is long on purpose.** A palette swatch, a
link-styled action, a tag's remove control, a dropdown option and a promote
button are all `<button>`s inside `.detail-section`, and the original's
catch-all `.detail-section button` would make every one of them a pill. Elevated
didn't exclude the tag's remove control, and the accidentally large × it got is
the one users liked -- Refined has it deliberately instead.

**The sticky search row needs the bar to be exactly `--bar-h`.** The bar's edge
is an inset shadow rather than a border, so it adds nothing to the 56px, and
the toolbar sticks at `top: var(--bar-h)`. Give the bar padding or a border and
the search row starts sliding under it.

**Elevated is frozen for documentation, and changes markup in exactly one
place, which renders nothing in the other two.** The site page's side panel is wrapped in `InspectorPanes` /
`Pane`; off, each is a fragment and the DOM is what it was. On, the sections are
grouped into Overview / Style / Pages with inactive panes `hidden` rather than
unmounted (SiteStyle polls; a half-written note would vanish). Everything else
Elevated does is CSS: the dashboard's command bar is the tab switcher and the
toolbar placed side by side by a grid on `main.page:has(> .tab-switcher)`, which
works only because every tab renders a fragment -- wrap a tab's output in a div
and the command bar comes apart. Its page-colour band reaches the window edge
by a shadow offset one margin, not by stretching the elements, so the tour's
spotlight still lands on the controls.

**There is no switcher any more, and the links are the way between designs.**
A floating Original / Refined / Elevated control sat in the bottom-right corner
while the three were being compared; it was removed once Refined was chosen.
To look at another design, open `/demo-original` or `/demo-elevated`; `/demo`
comes back. Browsers that visited during the comparison may still carry a
`kivli_compare` cookie -- nothing reads it now.

**The hero's top line rolls on a drum, clipped to its own row.** In Refined
the rotating line is `--brand-ink` and the fixed one (`.page-hero-rest`) is
`--text-muted`; solid purple across 60px was the heaviest thing on screen. Each
line turns on `rotateX` about an axis behind the text (`transform-origin: 50%
50% -0.6em`, `perspective` on the rotator), the leaving one up and away, the
arriving one up from below, both at once on one 0.9s curve. Two things were
wrong first, both caught in paused frames: fading the new line in fast put it
at 81% while still tilted 68 degrees, under a leaving line still at 77% -- two
lines stacked, which is the flash this replaced -- so opacity now follows the
turn and they cross at the midpoint; and unclipped, the arriving line swung
down through the grey line beneath it, so the rotator is `overflow: hidden`
with only a hair of padding (Figtree's descenders already fit a 1.02 line box;
0.16em of room let it show in the gap). The Original keeps its fade.

**There is one tooltip, and it is drawn in `<body>`.** `app/_ui/Tooltips.js`,
mounted once in the root layout, shows the grey pill for anything carrying
`data-tip`, after 250ms, below the control or above it near the window's foot,
clamped inside the window. Not a CSS `::after` per control, which is what the
lightbox first had: a card's `overflow: hidden` clipped the pill on the card's
heart, and the stretched-link rows already spend their `::after`. Controls say
`data-tip` and keep `aria-label`; nothing uses a native `title` tooltip any
more (the `title` props left are component settings, like ShareModal's). A tip
that wraps gets 10px corners instead of a pill. Colours are `--tip-bg` /
`--tip-text`, dark in both themes.

**Export for AI is one button, and its menu is drawn in `<body>`.** It opens
Copy and Download (`.more-pop` / `.more-item`), with no tooltip. It was a split
capsule for a day -- label copies, arrow opens -- which was two targets in one
shape. The menu is a portal at a fixed position, placed by `CopyForAI.js`
against the window (or the lightbox's panel, inside it): as an absolute child
it was cut off by the Details panel, which clips. It closes on scroll and
resize because it doesn't travel with the button, and it catches Escape on the
window in the capture phase so one press closes the menu and not the lightbox
under it. Refined's capsule rule for header buttons excludes `.copy-ai button`.
A lone icon button in a header row (Share on a collection) gets a filled 36px
circle.

**A site badge never comes up empty.** The letter is the first letter of the
name in any script, a whole grapheme (`\p{L}`, `Intl.Segmenter`): it used to
take the first plain A-Z letter, so "Đặng" was badged N.
`Favicon.js` asks gstatic for 128px when
drawing (stored URLs say 64, soft in the 44px header badge on a 2x screen),
scales a filled mark 1.08 so a disc drawn inside its square meets the border,
and with no image at all draws the name's first letter on `hsl(hue 42% 40%)`,
the hue hashed from the name so a site keeps one colour everywhere.

**Every library's filters are OR within a facet and AND across facets.**
Signage or Editorial, and Minimal. Websites and Components always were; Visuals
required every chosen tag at once and so went to nothing on a second medium.

**The strip under the search sits 12 / 12.** Search field to tag or folder
strip, strip to the count and view controls, on every tab -- measured 12/8 on
Websites and 12/18 on Resources before. Resources' view and sort controls live
on the count's row like the other tabs'.

**A finished import is shown the day it finishes, then not at all.** A batch
from weeks ago sat at the top of /import with two full bars, reading as
something still loading. The panel also lost the CTA's ramp band: two gradients
on one object, and the band read as a third bar that never moved.

**`useVariant()` is "original" on the server and the real answer after
hydration.** Fine for anything that renders after a fetch (the site page's
panel does); anything in the first paint that differs by variant would visibly
swap. Styling never needs the hook.

**The reel's jumps were measured, not spotted, and each had a cause.** The
first cut had ten visible jumps that weren't cuts, found by diffing every frame
of the render against its neighbours (`video/`, a 192x108 grey diff through
Remotion's bundled ffmpeg). Four causes: a tab painting its empty or loading
state for a beat; thumbnails not yet decoded when a filter re-rendered the
grid; the screenshot swapping instantly on Desktop / Mobile; and a click that
navigates showing the blank document between pages. `record.mjs` now wraps
each of those clicks in a *swap* (`swapClick`) that ends only when every
on-screen image has finished loading, and the edit holds the pre-click frame
and dissolves to the settled one over eight frames. A dissolve must survive
the squeeze: the idle seconds after a swap collapse into one output frame, so
anything keyed to source time rather than to output frames gets cut short.
The cursor is blended between samples too -- showing the last one alone drew
it in steps at any playback speed but 1x.

**Two saves with the same timestamp used to swap places on every poll.** The
demo's seeded library stamps thirteen sites with one `saved_at`, Postgres
promises no order for a tie, and the dashboard re-sorted each five-second poll
by date alone -- so a card could trade places with its neighbour while you
looked at it, which is what the reel caught after a tag filter.
`LibraryBrowser`'s `sortItems` breaks every tie by id now. Real libraries hit
it too: an import stamps a whole batch at once.

**Copy for AI is a rendering, not a model call.** `lib/exportMarkdown.js`
turns rows into Markdown and is pure; `lib/exportData.js` reads them, scoped
to the owner; `/api/export/[kind]/[id]` serves the owner (a GET, so the demo
can use it) and `/api/shared/[token]/export` serves a share link through
`lib/shareScope.js`, with `?site=` for one site. No Gemini anywhere, so a copy
costs nothing however often it's pressed. Every file opens with one
blockquote saying how far to trust each part -- measured colours and type, AI
tags and summary, the owner's notes -- and is dated, because a pasted file
goes stale silently. `?download=1` adds a Content-Disposition with a stable
name (`kivli-<slug>.md`, `kivli-collection-<slug>.md`) so a fresh download
replaces the old one in a project folder. Above 30 items a group renders
each site in brief, and skips reading discovered pages altogether.

`shared: true` on the loaders is what drops notes and hidden saves, and the
columns are listed in `exportData.js` rather than inherited from a helper, the
same rule as the share routes. A visual exports alone, from Copy for AI in
the lightbox's Details panel.

**Visuals go in collections, and every reader of a collection knows it.**
`schema_m22.sql` adds `visual` to `collection_item`'s check, the lightbox's
Details panel carries the heart and bookmark (`SaveActions kind="visual"`), and
Favourites, the collection list's covers, a collection's page and `RecordGrid`
all read `/api/visuals`. The visual DELETE route removes its `collection_item`
rows, as every polymorphic delete must.

The three readers that came after: a shared collection (`/api/shared/[token]`
returns a `visuals` array with its columns listed, no notes, no review flag, no
favourite; the page gives it a tab whose cards go out to the case study, since
a stranger has no lightbox to open), a collection's Copy for AI (`loadVisuals`
in `lib/exportData.js`, rendered by the same `visualMarkdown` a single visual
uses, and counted apart in "What these have in common" because a visual's
vocabulary is medium rather than blocks) and the MCP server (`list_collections`
counts them, `get_collection` attaches each visual whole beside the website
thumbnails). Only a collection reaches visuals from a share link: no tab-level
scope covers them yet, so a library share still leaves them out -- on purpose,
and the next thing to decide if visuals ever get a share scope of their own.

**A visual is found by its project's name too.** Its own title says what is in
the picture ("Bus stop wayfinding sign") and the client is on the project, so
"Uber" found none of the Uber work. The board matches `project_title`
(attached by `/api/visuals`), and search-counts and the MCP use
`lib/visualSearch.js`; all three have to agree or the cross-tab nudge lies.

**A visual can come from your own files, and then it has no url.**
`schema_m24.sql` makes `url` and `domain` nullable on `visual` and
`visual_project`; one upload batch is one project, described in one request.
Anything that renders a visual's credit has to cope with neither existing --
the lightbox says "Uploaded from your files", the export says so in Credit,
a shared card falls back to the image. The file never passes through a
function: `/api/visuals/upload` hands out signed upload URLs, the browser PUTs
straight into Storage (no key needed, CORS is open), and
`/api/visuals/upload/[id]` reads it back, encodes the WebP pair and deletes
the original from `uploads/`. That is the whole reason for the detour: Vercel
refuses a body over 4.5MB, and a retina screenshot is routinely bigger. An
animated GIF stays animated (sharp `animated: true` to animated WebP).

**A visual can be a looping video, and the picture is still its poster.**
`visual.video_url` is the stored MP4; `image_url` / `thumb_url` are its poster
frame, so every reader that only knows pictures keeps working, and only the
board, picker and lightbox play it (`app/_ui/VisualMedia.js`, in-view only,
never under reduced motion). Extraction reads `<video>` sources and Webflow's
`data-video-urls`, keeps MP4 only (sniffed on `ftyp`, not trusted from
Content-Type), stops downloading at `MAX_VIDEO_BYTES` (15MB -- storage is 1GB
for everything) and counts the rest into `videos_too_large` for the picker to
say. Dimensions come from the MP4's `tkhd` box. A video with no poster is
stored with `needs_poster` and the picker draws a frame in the browser
(`lib/videoFrame.js`) and posts it to `/poster`, one at a time because each
write replaces the whole candidates jsonb -- before the AI sort, since the
model can only look at a still. Every delete goes through `mediaFiles()`, or
the MP4 is left in storage.

**A social post is read as a post, and the platform is never the credit.**
`lib/platforms.js` knows the hosts, `lib/postSource.js` reads them. The author
comes from the page's JSON-LD and goes in `agency_name`, their profile in
`creator_url` (`schema_m28`, on the project and each visual). Not from JSON-LD
on an agency's own site: there the "author" is whoever posted the blog entry,
and not asked of the model either, which answers "LinkedIn". Short links
(`lnkd.in`) are followed at save, and the query string goes, because LinkedIn's
names whoever copied the link.

LinkedIn's signed-out page is one post followed by other people's, so
everything outside the first `main-feed-activity-card` is removed before the
images are read. Its videos are in `data-sources`, and its share image is the
video's cover with a play button painted on -- which is what got saved the
first time, looking exactly like a clip that won't play. So a post's share
image is only used when the post offered nothing else. X is read from the
endpoint its own embeds use. Instagram, Dribbble and Behance refuse outright;
the error says to upload it and use Edit Credit, which applies to the whole
page's images, or to the one image if it was uploaded.

A post's clip comes in several sizes and the largest can be over the 15MB cap
(James Barnard's is 16.2MB at 720p, 13.3 at 640p), so `downloadBest` steps down
before giving up.

**A linked clip is looked through in the picker, where there is a decoder.**
It used to be sorted on its cover alone, and Aman Sidz's cover is a blue
gradient. The picker draws five moments of each video before the AI is asked
(`grabClip`, sharing `MOMENTS` with uploads) and posts them with any missing
poster to `/poster`; they are kept as `video_frames`. A page of clips shares
`FRAME_ALLOWANCE`, never under two each, and 30 seconds of drawing. An import
sorts with no browser open, so Regenerate in the lightbox draws them for any
clip that has none (`/api/visuals/[id]/frames`) -- which is also how clips saved
before this get theirs.

A site behind Cloudflare's check (wearemotto.com: 403 to the fetch, fine in a
browser) is not worked around, an archive or a second way in included. The picker
says so, and the same screen takes the page's images by drop, paste or file
(`app/_ui/PageDrop.js`): the URL stays the workflow and the images land under it.
Each is saved as it lands, because collecting means going back and forth to the
page; `startUpload` joins the page's project instead of making a batch, only when
it is `failed` or `saved` (one mid-pick holds candidates a save would discard).
The maker starts as `guessMaker`'s guess from the domain, editable there.

A bookmarklet that read the page from the owner's own tab was built and taken out
the same day (2026-11-23): setting up a bookmark was more friction than the paste
it replaced, and it landed on its own install page when used. A URL is the
workflow, and the browser extension is what replaced the bookmark. Its page reader
is `extension/reader.js`.

Two things it taught extraction stayed. Behance links each image to a page under
the project's own, so a link beneath this page isn't a link away. Dribbble's
animations are GIFs, so a GIF is kept moving (`encodeAnimated`, shared with
uploads, 400 frames a page).

**Every clip is tagged Video or Motion Graphics.** The model picks which
(`clip`, null for a still) and the code guarantees one; the two tags are made
for an account that lacks them and are never offered for stills. A clip the
model answered about without choosing is Motion Graphics. Component clips have
no medium facet, so they don't get one.

An image the AI passes over gets no tags, so keeping it anyway used to leave
it bare. Posts are sorted with `describeOnly`, and anything else kept without
tags is queued for them; a whole-project describe only tags what has none.

**The lightbox is `100dvh`, and on a phone its arrows are under the picture.**
At `100vh` an iPhone counted the space Safari's bars cover, the box came out
taller than the screen, and being centred it lost its top row -- close and
Details -- above the edge. At 640px and under the arrows sit side by side,
pinned 32px off the foot of the screen in the stage's 92px bottom padding --
under the caption they rode up and down with each picture's height. Both are
always drawn, the missing one disabled, so neither moves. A clear sideways
swipe does the same, on a video too except one starting in its bottom
`VIDEO_BAR_PX` (64), where a drag is a scrub: ignoring videos outright meant
no swipe on clips, which is most of what gets opened. On a touch
screen the board's tiles carry no caption and no buttons: there is no hover to
reveal them, and two across the words covered the work.

**On a phone a `.pick-head` puts its badge on a row of its own.** Between the
badge and All Visuals the title ran to three lines, the badge centred on all
three and the button broke in two. At 640px and under it is a grid: badge and
button (where there is one) on top, the title and note full width beneath, on
the saved page, the picker and the crop page alike. A saved page's board also
never gets more columns than it has pictures there, or a one-image save sat in
half the width beside an empty column.

**The lightbox's Details panel is a drawer, kept mounted to close.**
`.lightbox-panel-holder` animates its width from 0 to 400px with the panel
pinned to its right edge, so the picture resizes continuously and the panel
reads as sliding in from the screen's edge; on a phone the holder slides over
the picture with a transform instead. `PANEL_EXIT_MS` in `Lightbox.js` keeps
the panel mounted for the close transition and must match the CSS. The fade
is deliberately shorter than the slide both ways: a slower one measured as a
holder 233px open around a panel at 9% opacity, an empty strip arriving
before its contents.

**An uploaded component is a capture that came through another door, and an
empty `source_url` is how everything knows.** `schema_m25.sql` makes it nullable
on `component`, and `url` / `domain` nullable on `component_capture`. A file goes
straight to Storage the way a visual's does, then becomes a `component_capture`
row that is already `ready` (`lib/componentUpload.js`), so the crop tool, the
"Ready to crop" list, Discard and the save route all work on it unchanged and a
half-finished one survives the tab. Cropping is optional there and only there:
`cropRect` null means the whole image, refused for anything with a url, because
a whole captured page is a site. One file opens in the crop tool; a batch waits
on the list, with Use As Is per row and Use All As Is above.

Things that read a component have to cope with no page: the arrow and Visit
Source go, the badge is a letter, the Desktop / Mobile switch goes (there is one
image), and a shared card opens the image with `source={null}`, or its badge
would be the favicon of the Supabase host the image sits on. The original keeps
up to 3840px of width, because every crop is cut from it; kept whole, `image_url`
IS `source_image_url`. Deleting the component deletes those files, unless another
row points at them, which the demo's copy does.

**An uploaded clip is never decoded on the server, so the browser does all the
looking.** `lib/clip.js` draws the poster and five stills across the clip off the
file itself, before anything is sent, and they travel with the `process` request
as a form. They are kept (`video_frames` jsonb, `schema_m26.sql`, on `component`
and `visual`) because the AI may not answer until tomorrow and Regenerate asks
again in months. All five go into ONE request, labelled as frames of one clip in
order; a visual's clip is one entry in the batch holding an array. The poster is
`image_url`, so nothing that shows a component as a still had to change, and
component cards never play: a looping 25 MB card in a grid is real egress.

A component clip is a component the moment it lands -- nothing to crop, so it
never waits on the crop list -- and `recrop` refuses one.

**A MOV is an MP4 with a different name, and only the name is changed.**
`lib/mp4.js` reads the container's boxes, in the browser to refuse before
uploading and on the server to be sure. H.264 8-bit 4:2:0 is the only thing
taken, because HEVC, ProRes, AV1 and High 10 don't play everywhere; every refusal
names the format and the QuickTime Player menu that fixes it. No transcoding: the
headers of real Mac screen recordings were all H.264, so there was nothing for a
pipeline to rescue. If HDR screen recording ever becomes the default, it is HEVC
and that answer changes. `strip()` then rewrites in place -- `qt  ` brand to
`mp42`, every track but the picture to `free` with its samples zeroed, and `udta`
/ `meta` the same -- so no sound or location survives at a public URL. A
fragmented MP4 with sound is refused, since it has no table saying where the
sound is. Checked in Chrome 157 and in AVFoundation (Safari's engine); Firefox is
not installed here and is reasoned about, not tested.

**Every upload limit is in `lib/uploadLimits.js`.** 25 MB a file, 20 files, 4 clips
at a time, and 15 MB for a loop pulled off a case study, which nobody chose by
size. Supabase's free plan stops at 50 MB an object and 1 GB in all. Deleting
either kind goes through `mediaFiles()`, which includes `video_frames`, so any
read that is about to delete must select all four columns.

**Components have the retry queue now.** They never did: a crop saved while
Gemini was busy stayed unnamed until someone pressed Regenerate. `describeComponent`
in `lib/componentCrop.js` queues only a component with no summary -- a Regenerate
or re-crop of a described one reports its failure and changes nothing, because a
queued version of it would have to clear tags edited by hand since. `enrich-queue`
drains three, last. An upload is saved at once and described by a second request,
so its queue entry is ten minutes out: only a tab that closed ever reaches it.

**The browser extension is `extension/`, and it signs in with cookies it never
reads.** Plain JavaScript, no build. A host permission for the app's address is
what makes Chrome send the session cookie from the panel, SameSite=Lax included,
and it covers no other site; the rest is `activeTab` and `storage`. The address
is in both `config.js` and `manifest.json` and they must match. It is the public
gamma-six one, and a session on the matt-e28c address doesn't count there.

Saves run in the service worker, since the panel dies when you click the page; a
port from the panel tells the worker whether to say how it went on the icon
instead. `/api/extension/save` saves and files in one request for the same
reason. It dedupes, so a page you have is filed rather than saved again.

Visual reads the open page (`reader.js`, injected with `scripting`, only once
Visual is chosen) and lists its images; `/api/extension/visuals` downloads the
ticked ones and saves them without the picker, marked `chosen` so nothing
downstream can untick them. Kivli never fetches the page itself, which is the
point. It does fetch the image files, so a site that guards those too still fails,
and says so. A clip among them goes to the picker, because frames need a decoder.
An image still waiting to lazy-load is its placeholder's size, so size says nothing
about it. Having Kivli read the page instead is offered only for a clip in an X or
LinkedIn post; as a standing second button it failed on exactly the pages the panel
exists for.

Component photographs the visible tab and uploads it the way an uploaded component
goes, with `pageUrl`: a capture with a url and the file name "Screen grab". It opens
`/components/crop/<id>`. A page captured from Add is named "Full page", so it waits
on the crop list too if you leave; one from before 2026-11-24 has no name and stays
off it. `/?crop=` and `/?job=component:` are what older extensions send, and redirect.

`/api/extension/lookup` is a POST so the page's address stays out of logs, which
also means a demo pass is refused and the panel asks you to sign in.

A resource that already has a folder before its first description was filed by a
person, so `runResourceEnrichment` leaves its folders alone; Regenerate doesn't.
It is queued ten minutes out at save, the same net an uploaded component has.

Chrome serves an unpacked panel off the disk but keeps running the old manifest and
worker until a reload. 0.2.0 met that as a missing `chrome.scripting` and said the
page was at fault, so the panel compares the two versions first and offers Finish
Updating. That is why the version has to go up with every change.

`chrome-store/` holds the Web Store listing: the zip (gitignored, built by the pack
script with the manifest at its root), images, and `listing.md` with the answer to
every field. `/privacy` is the policy the store checks those answers against, so a
new permission, or anything new sent, is a change in all three. Its host permission
is the app's address: a new domain is a new version and another review.

Gemini's free plan may not serve an app offered in the EEA, UK or Switzerland, or to
under-18s, and forbids personal or confidential input: hence US only in the store and
the warnings on `/privacy`. Deleting a component keeps a page capture's files, since
others may be cut from it, and removes a screen grab's.

The capture logs are public because the repo is, and they printed every saved
address. The first step of both workflows masks it.

After changing anything in `extension/`: raise the manifest version, run
`node scripts/pack-extension.mjs` and commit the zip, or `/extension` hands out
the old one. The panel must stay under 600px, which is why its lists float and
the image grid measures what is left. Tested
in Chromium against the app and a stand-in database (Playwright, the panel opened
as a page with `chrome.tabs.query` replaced); a real toolbar click is not.

The panel's kinds are one row, icon beside word, 420px wide to fit them; stacked
icons were rejected. Picked images wear Kivli's own picker's tick, white in dark and
near-black in light, never the orange.

**Cropping is a page, `/components/crop/[id]`, with the visuals picker's beats.** Bar
and grey shapes while it's captured, then the image, then the component's own page. It
was a panel on the dashboard, under the headline and tabs, and read as the home page.
The box is fractions of the image, never screen pixels: pixels measured once at load
went stale on a zoom or a resize, so the dimming missed a side of the picture and the
box stopped short of its edge. Pointer capture, edge scrolling and four mask panes
replaced the mouse handlers and the hand-built polygon.

**Seeing a visuals save is `/visuals/projects/[id]`, not the board.** A saved project
shows what was kept from that page (`SavedVisuals.js`), the newest save first by its
shared `saved_at`. The picker and the extension's See Them both land there.

**Kinds run Website, Component, Visual, Resource**, from `app/_ui/kinds.js`; the
extension, `lib/features.js` and the shared page keep their own lists in that order.

**A container's hover rule beats the solid button inside it.** `.crop-actions
button:hover` outweighed `.crop-save`, so its label went the colour of its own fill
(1.12:1), and `.modal-foot button:hover` turned Delete grey. A special button in a
styled container states its own hover. Every control was measured by forcing :hover
in both themes: nothing under 4.5:1 (2.5 for an icon), no disabled button reacting.

**`/design` is the design system, for the owner's account only.** `isOwner`
(`lib/owner.js`, `OWNER_EMAIL`, the same gate as Invites); anyone else gets a 404. It
reads the live stylesheets (`app/design/readStyles.js`), so a token added tomorrow is on
it tomorrow. Only two lists are by hand: what each token and text style is *for*
(`tokens.js`) and which components to draw (`components.js`). A new control goes in the
second, wearing its real classes. Its own classes all start `ds-`, and the reader skips
`.ds-` and Elevated, so the page never counts itself. Icons are generated:
`node scripts/design-icons.mjs`.

A state can't be put on an element, so every `:hover` / `:focus` / `:active` rule is
written again with a class in its place. A gap is a state whose computed style equals
rest; nobody marks them. A pane wears a theme by carrying its raw tokens inline. Shadow
samples skip `vmax`: the tour's spotlight was one of them and dimmed the whole page. The
production build adds `--lightningcss-*` tokens, skipped too.

Edits live in `localStorage` (`specimen.design`) and `DesignOverrides`, in the root
layout, puts them on every page of that one browser. They're a way to try things; the
stylesheet stays the source. Values are checked before they reach a `<style>`, and a hex
edit moves its `-rgb` twin.

**Text sizes are nine names, `--type-display` to `--type-caption`, set in `refined.css`.**
Never a number. `globals.css` uses the same names with the Original's numbers, which stay
frozen, so a size in a shared rule can be a name without moving the Original; `--type-micro`
(11px there) is the caption here. The last block in `refined.css` holds jobs that were set
at two sizes on different screens. The written pages (`.prose-page`) keep their own reading
scale in numbers. Checked by reading every text node on 32 screens at two widths, so
compare rendered text, not the stylesheet: the stylesheet said 29 sizes, the screen 13.

**Every button label is 500, the main one included, and in the app's face.**
Controls don't inherit a typeface: the browser hands them its own, Arial in
Chromium, which has a regular and a bold and nothing between. So for months
most buttons were Arial, a 500 label rendered regular and a 600 one bold --
too light beside too heavy, the bold one wide enough to read as tracked out.
`:where(:root[data-variant="refined"]) :where(button, input, select,
textarea) { font-family: inherit }` fixes it at zero specificity, so anything
naming its own family still wins; 500 is then SF's real Medium, the middle the
owner asked for. The Original still renders Arial, frozen like the rest of it.
The fill says which button is primary, not the weight. The dashboard's tabs
and the Tags page's section heads stay 600: one is navigation, the other a
heading. The Add box's answers share its width.

**A button that names no colour is the browser's colour, which on an iPhone is
blue.** Filters read as a link there. The same zero-specificity rule that gives
controls the app's face gives buttons `color: inherit`.

**A field under 16px makes an iPhone zoom the page and stay zoomed.** Saving a
link from the Add box (14px) left the dashboard cropped off the right edge. On
a touch screen (`pointer: coarse`) every field is 16px, with `!important`
because a dozen field rules name their own size.

**A phone's dashboard is the search and Filters, nothing else.** At 640px and
under the tag and folder strips, the view switch, the tile sizes and the sort
menu are hidden, and Filters opens with them at the top: `FilterModal`'s
`choices` (sort and view; tile size on Visuals), drafted with the tags and
applied by the same button. `.filter-choices` is hidden everywhere else, and
Resources' Filters button shows on a phone even with no folders to filter.

**The phone audit, and how to repeat it.** Every screen was shot at 390 x 844
with Playwright from `video/node_modules` (touch on, the demo pass, the tour
key set to `seen`), and each page checked for anything past the right edge.
What it found and what changed: the bell's panel ran off the left edge, so it
hangs from the bar edge to edge like the menu; Visuals went one tile across
at every size, so below 600px the sizes mean three, two and one across
(`PHONE_COLUMNS` in `masonry.js`); a resource row's controls took a column all
the way down, so its summary and tags run under them; list rows measure their
tags with `TagRow`'s `max` instead of wrapping a fixed four; the progress
panel's "All features" link poked out of the panel below 900px and goes with
the hidden tip; a record's title is `TitleField`, a textarea that grows, because
an input can't wrap and a long name was cut off mid-word; and a component's
date reads like a site's. A tooltip that showed in the shots came from
Playwright's mouse-style taps; `Tooltips.js` already ignores touch.

**Every `:hover` rule sits inside `@media (hover: hover)`, and a new one has to
too.** iOS applies `:hover` on a tap and keeps it until you tap something else,
so a tapped row, chip or button stayed highlighted. All 195 hover rules in
`globals.css` and `refined.css` were wrapped by a script that parsed the
nesting and split the 13 selector lists that mixed hover with other states, so
the rest of each rule still applies everywhere. Desktop was fingerprinted
before and after on four screens (every element's computed style, identical);
a mouse still changes the Filters border, a touch screen doesn't. Anything that
was only *revealed* on hover needs a `(hover: none)` answer of its own: the
resource row's controls and the visual caption already had one, and a website
or component card's heart and bookmark and the picker's captions got one. Not
a visual tile's buttons -- two across they covered the pictures, and the
lightbox has them. Elevated was left alone, being frozen.

**Every button is a capsule in three kinds, and there is one tick.** Solid for the one
main action (orange in a dialog or popover, ink on a page), filled grey for the rest, 30px
for small ones in a row or panel. The block "Every button is a capsule" in `refined.css`
caught the last dozen still on the original's 6-8px corners, found by reading every
control's radius, height and fill on 32 screens, not by looking. `.select-box` is drawn by
us everywhere, with an indeterminate state for a part-picked list; the browser's own was
a different object in dark mode.

**Four of the current design's greys are other greys by an older name.** `--chip-bg` is
`--field-bg`, `--surface-soft` is `--surface-hover`, `--text-body` is `--text` and
`--text-faint` is `--text-muted`, written as `var()` in `refined.css` so the Original keeps
its own. Use the new name in anything new. `--stage` and `--surface-sunken` share light
values with the hover and field greys but stay their own tokens, because dark mode needs
them apart. The design page skips a bare `var()` alias when it counts look-alikes. Text
now has three greys, and all three pass on every fill.

**Refined's colours are three tiers, and the third is small on purpose.** The
first block of `refined.css` is the primitives: every colour once, named
`--gray-956`, `--orange-552`, where the number is L* x 10 (Material's tones),
so 1000 is white and the gap between two names is how far apart they look.
Measured, not a round ladder, because the values came first. The semantic
tokens point at them (`--surface-sunken: var(--gray-942)`), dark mode points
the same jobs at other steps, and no rule reads a primitive directly. A
colour a rule uses at an alpha needs a `-rgb` twin on the primitive too. The
brand and status tokens used to come from `globals.css`; Refined restates them
in BOTH blocks, because one set only in the light block (0,2,0, later in the
cascade) beats the Original's dark value and stays light in dark mode. The
component tier is the few shared numbers (`--control-h`, `--card-min-*`,
`--row-thumb-w`): with one brand and hand-written CSS the class is the
component layer, so don't add a token per property. The Original still writes
hex and stays frozen. `PRIMITIVE` in `app/design/tokens.js` is how /design
tells a primitive pointer from an alias; a new hue needs adding there. Swapped
in with zero visual change, checked by every element's computed colour on 14
demo screens in both themes, before and after (4,222 elements, identical).

**Unavailable and working are two states, and every control has both.** The end of
`refined.css` holds them: anything `:disabled` is at half strength, and a disabled button
with `aria-busy` keeps its label readable and breathes. So a button whose label turns into
"Saving…" needs `aria-busy` beside its `disabled`. A field is marked wrong with
`aria-invalid`, only where the form itself checked it: a server error isn't the field's
fault. Every hover needs `:not(:disabled)` or it answers on a dead button. A held tab has
no hover on purpose.

**Something worth knowing that isn't an error is a `.notice`.** A wash of
`--warn-text` at 7% with an 18% hairline, never the queued states' solid fill
(in dark mode that was a brown slab heavier than the button under it); the
icon in a 30px square at 14%, centred on however many lines the text runs to;
the icon held top-left at 10px from both edges (centred on a long note it
belonged to neither), and the text trimmed with `text-box: trim-both cap
alphabetic` -- a line box carries more room above the capitals than below the
baseline and sat the words low -- then padded `(30px - 1cap) / 2` so the first
line sits on the icon's middle. It sets no margin -- the caller does (`.add-pop .notice`, `.page-notice`). It is
`app/_ui/Notice.js`, with an X opposite the icon when given `onClose`. Worn by
"You saved this page on…" in the Add box and by a resource save that worked
but couldn't be described; on /design under Feedback. A load that failed is
still `.error`.

**Clipboard writes have to start inside the click.** Safari ends the click's
permission while the export is being fetched, so `fetch` then `writeText`
fails there silently. `copyMarkdown` hands the clipboard a `ClipboardItem`
whose content is a promise, falls back to `writeText`, then to a hidden
textarea and `execCommand("copy")`. That last one is not nostalgia: the Browser
pane denies the Clipboard API outright (`Write permission denied`), and only
the old route got through. It also can't read the clipboard back, so verify a
copy there by listening for the `copy` event, and check the text itself by
fetching the route.

**The header's action row needed a width to wrap inside.** Refined's phone
rule already said `flex-wrap: wrap` on `.detail-actions`, and it did nothing:
the row keeps the original's `flex-shrink: 0`, so it laid out at full width and
ran off the edge the day Copy for AI made it wider than a phone. `max-width:
100%` is the fix. The Original still overflows on a phone, as it always did.

**Kivli is an MCP server, and it adds but never edits.** `/api/mcp` speaks
Streamable HTTP statelessly: a fresh `McpServer` and transport per request,
answering in plain JSON (`lib/mcp/auth.js`'s `serve`), because a serverless
function keeps nothing between calls and no tool needs a conversation. Seven
reading tools in `lib/mcp/server.js`, their reads in `lib/mcp/library.js`, and a
save is rendered by `lib/exportMarkdown.js` -- the Copy for AI renderer -- so it
reads the same pasted or fetched.

Four writing tools in `lib/mcp/writeTools.js`: `save_websites`,
`save_resources`, `create_collection`, `add_to_collection`. Nothing deletes,
edits, merges or retags -- a misread request should leave something to tidy
up, never something to recover. They are registered only when `owner.demo` is
false, which is the whole of why `/api/mcp/demo` can answer as the demo account
with no sign-in and no rule at the door: the tools that write do not exist
there. Anything that builds a server for the demo must keep passing
`demo: true`.

They save through `lib/saves.js`, which is also what the Add box, the resource
save and the collection routes call -- the save logic was moved out of those
routes so a chat and the app run one save rather than two that agree today.
The routes still own the session and the status codes; `SaveError` carries
both the message and the status. Websites past `SITES_NOW` (3) in one call go
to the capture queue like an import, because each one is a page fetch inside a
60s request; resources past `RESOURCES_NOW` (3) are queued for enrichment,
because each is a Gemini request out of twenty a day. The MCP dedupes on the
normalised URL and hands back what's there. The Add box checks too, and says so
in the box (`existing` on a 409, shown by `AddMenu`): a resource's message used to
be printed at the top of the page, behind the box, so a repeat save looked
broken. A website page is refused with Open It; a different page of the same site
saves as normal. A page captured for components before offers Crop From It or
Capture Again (`again: true`), since it can rightly give up another block. Visuals
already reopen the picker with what you kept marked.

A collection named in a write is matched exactly, ignoring case, and made if
missing -- never the partial match `findCollectionId` uses for reads, because
filing into the wrong collection is noticed late. `save_resources` takes an
optional `title`: the resource save's `cleanSiteName` turns "Inter - Google
Fonts" into "Google Fonts", which the app's own Add still does. The AI knows
the font's name, so it can say.

Apps approved before the write tools existed gained them without being asked
again -- Supabase skips the consent page for an app it has already approved.
The consent page now lists what an app can add.

**Nobody finds an MCP server by looking, so two prompts tell them, and both
run out.** `MCP Server` (it was "Connect an AI"; the page is titled after the word every AI app uses and explains it underneath) sits in the menu and footer, which serves people
who already know. The rest hear it at the moment it is true: after a
successful Copy for AI -- that person is carrying the library into an AI by
hand -- a card under the button suggests connecting instead, three times at
most and never again once it is closed, followed or an app is connected. And
`ConnectNote` puts one card on the dashboard for accounts that predate it,
gone the first time it is closed and never drawn at all if the server says an
app is already connected. A card, not a band across every page: the top band
is the demo's, two stacked bands read as an alarm, and a one-time setup does
not earn a prompt that stays. Not in the demo, which already has a tour; the
nudge does show there and points at the no-sign-in demo address. The rules
live in `app/_ui/connectPrompts.js`. The nudge opens away from whichever edge
is nearer, because the button is at the right of a site's header and the left
of a collection's.

**Sign-in is Supabase's OAuth 2.1 server; Kivli owns only the consent page.**
Supabase issues, refreshes and revokes the tokens. In its dashboard,
Authentication -> OAuth Server has to be on, with Authorization Path
`/oauth/consent` and dynamic client registration enabled, and Site URL must
be the production address, since the consent URL is Site URL + path.
`/.well-known/oauth-protected-resource` tells a client that Supabase signs
people in; the route checks each Bearer token with `getUser()`, not by
reading its claims, so Disconnect on `/connect` signs an app out on its next
call. Verified with a real token: 200, then 401 `invalid_token` the moment the
session was signed out. `/.well-known/oauth-authorization-server` is a
pass-through for clients on the older spec and answers 502 until the OAuth
server is switched on. `/api/mcp` and `/.well-known` are in `PUBLIC_PATHS`
because an AI app carries no browser session. The consent page wants a real
session: a demo pass is a stranger holding someone else's copy.

**Apps with access is one row per app, and hides when there are none.** Supabase
keeps a record per approval, and re-adding a connector makes another, so one
app listed as three identical rows. `/connect` groups them by name, the only
thing an approval says about itself, and Disconnect revokes every one in the
row, reporting a partial failure rather than passing it off. The count stays
visible: names are self-declared, so an approval you don't remember is the
signal. A list that fails to load says so, because hiding is what empty means.

**Sign-in's `next` keeps its query string now, and it only takes a path.** The
consent page is nothing without its `authorization_id`, and middleware used to
send `next` as the pathname alone. With that fixed, `?next=https://elsewhere`
would have bounced a fresh sign-in off-site, so the login page now accepts
`/...` and nothing else.

**Screenshots go to a model in sections, not whole.** The same reason as
`screenshotParts.js`: a 1440 x 15,000 page handed over as one image is
squeezed to a postage stamp. `lib/mcp/images.js` cuts desktop at 1.25x its
width and mobile at 2.2x, overlapping 8%, as JPEG no longer than 1,400px (every
client takes JPEG; not every one takes WebP). `get_item` attaches part 1 and
`get_screenshot` scrolls; the renderers take `imagesAttached` to drop "Images
are linked, not included", which would be wrong there.

**Anything that reads "all of them" has to page.** Supabase returns 1,000
rows and says nothing: `taggable` holds 1,778 across the two libraries and a
plain select hands back exactly 1,000. `lib/paging.js` is the way past it --
`allRows(build, label)` walks `.range()` a thousand at a time, and
`allRowsIn(ids, build, label)` splits an id list into hundreds (a whole
library of uuids in one `in.(...)` is a query string tens of kilobytes long)
and pages each chunk. Both throw with the label on a failed page, because
returning what was read so far is the `data`-without-`error` bug again.
`attachTags`, `attachCapturesAndTags`, `/api/tags`'s counts, the tag merge,
`/api/collections`, a collection's items, `/api/search-counts` and the shared
folder and collection reads all go through it.

It was not hypothetical by the time it was fixed: the owner's library carried
1,238 tag links against its own vocabulary (the visuals account for half), so
Manage Tags had been showing usage counts read off the first 1,000. The merge
was the dangerous one -- it reads the source tag's links, moves them, then
deletes the source, so a link the read never saw was a link the merge
destroyed.

Every page is ordered by `id` on top of whatever the caller asked for, and
that is load-bearing rather than tidy. `.range()` over an order with ties is
not a stable walk, and a desktop and mobile capture share one `captured_at` on
purpose. A builder passed in is a function, not a query, because a builder is
spent once it has been awaited. Still unpaged, because nothing is near the
cap: the plain `site` / `component` / `resource` / `tag` list reads and the
`search_sites` RPC, which are one row per save or per word.

The MCP server's own `allRows` in `lib/mcp/library.js` was written before `lib/paging.js` and
does the same walk, so there are two copies of it; it is safe to point it at the shared one.

**There is a worst-case data switch on the dev server, and layouts get checked
against it.** `app/_ui/DevFixtures.js` wraps `fetch` and rewrites the real
responses from `/api/sites`, `/api/resources`, `/api/tags`, `/api/collections`
and a record's own route: the first rows of each list get one awkward value
apiece (a 64-character domain, a German compound, Japanese, Arabic, emoji with
markup in it, no name, a broken icon, one tag wider than its card), and there
are Empty, One and 1,284-row positions too. `?data=worst` on any URL, or the
switch at the foot of the page; it stays in sessionStorage. Patches are keyed
by record id, so a card and its own page agree. It goes through the demo pass
and changes only what the browser is handed, so it writes nothing. The root
layout `require`s it behind the NODE_ENV test rather than importing it: an
import shipped the whole fake library to production, unused, and the require
lets the build drop it. The first run (2026-11-30) found fourteen problems; the
one worth remembering is that the review queue gave its text column 0px on a
phone and nobody saw, because the demo's queue is empty. Empty demo data hides
layouts the same way kind data does.

**Three small helpers came out of it, and new code uses them.**
`lib/textLimits.js` is the one list of name lengths (120 for a save's name or
title, 80 for a collection, 60 for a tag), read by the field's `maxLength` and
the route that stores it; names the app writes itself are `clip`ped, names a
person typed are refused. `lib/displayDomain.js` turns an `xn--` domain back
into its script for display only -- stored values and links keep the ASCII.
`lib/formatCount.js` puts the separator in a count (1,284). And a save with no
name of its own is called by its domain, which is then not printed a second
time beside itself.

**Long words need `overflow-wrap: anywhere`, and the rest of that block is
where they got it.** The end of `refined.css` holds the worst-case fixes: a
name, title or tag label that is one unbroken word breaks rather than pushing
its row off the screen, a headline row's domain is what gives way (and is
hidden on a phone, like the list row's), a review row is a grid at 640px and
under, and a lone chip too wide for its card is shortened with its word as a
tooltip (`TagRow`'s `cut`) instead of leaving "+1 more" on its own. The
Original was left as it is, being frozen.

**Only the first tooltip waits.** `Tooltips.js` holds the 250ms beat for the
first tip in a run; after that the next one shows at once and without its fade
(`app-tip-instant`) while the pointer keeps moving between controls, for
`WARM_MS` (400) past the last one so the gap between two icons doesn't break
the run. A press, a scroll or focus leaving ends it. Touch still gets nothing.

**Menus grow out of their button, and close instantly.** Add, the bell, the
More menus and Sort take `refined-pop`: 150ms from 96% and transparent, on
`--ease-out` (`cubic-bezier(0.23, 1, 0.32, 1)`), from their top-right corner
because that is where each is pinned. Export for AI's menu sets its own origin
in `CopyForAI.js`, since it can open leftwards or above. The empty library's
centred Add has its own keyframe that carries the `translateX(-50%)`, or it
would slide in sideways; on a phone the bar's sheets drop 6px instead. Not the
search suggestions: they open on every focus, and a thing seen that often
shouldn't move. Dialogs keep opening from the centre. A new popover pinned
somewhere else needs its own `transform-origin`, and one positioned with a
transform needs its own keyframe. Paused frames can't be judged in a hidden
Browser pane, which freezes animations: step them with `getAnimations()` and
`currentTime` instead.

## Local environment

- `git push` is blocked by the sandbox on this machine. Commit normally, then
  push via **GitHub Desktop → Repository → Push**.
- Claude.app needs **Full Disk Access** (macOS System Settings → Privacy &
  Security) to read this folder. Without it every file operation returns
  "Operation not permitted".
- Node is the official 22 LTS build unpacked into `~/.local/node` (no nvm, no
  `~/.zshrc` on this machine). Put `~/.local/node/bin` on PATH for npm.
- `kivli-dev-local` in `.claude/launch.json` runs `next dev --webpack` with
  that Node. Turbopack's dev server can't fetch the Google fonts from the
  preview sandbox (`Can't resolve '@vercel/turbopack-next/internal/font/google/font'`);
  webpack can. A production `next build` (Turbopack) works fine from a shell.
