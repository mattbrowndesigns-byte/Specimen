"use client";

// The one page written about the project rather than for the people using it.
//
// It lives in the app instead of anywhere else for the obvious reason: the
// thing it describes is two clicks away, it deploys with everything else, and
// it costs nothing, which is the rule the whole project is built around. It
// takes the prose layout whole -- same 4+8 rows, same sticky headings, same
// closing panel wearing the capture bar's ramp -- and adds only the three
// shapes a case study needs, which live under "Case study" in globals.css.
//
// The closing panel points at /demo, the real app on a read-only pass. It used
// to point at a share link held in NEXT_PUBLIC_SHOWCASE_SHARE, which was never
// set on Vercel, so the panel never rendered in production -- and a share page
// shows the library without the product, which /demo was built to fix.

export default function CaseStudyPage() {
  return (
    <>
      <main className="page prose-page">
        <header className="prose-head">
          <h1>A design library that reads the sites you save</h1>
          <p className="prose-lede">
            Paste a URL. It photographs the page, measures the colours it actually paints,
            identifies the typefaces from their letterforms, and files it against a vocabulary I
            already design in.
          </p>
          <dl className="case-meta">
            <div>
              <dt>Role</dt>
              <dd>Solo: research, product, interface, code</dd>
            </div>
            <div>
              <dt>Running cost</dt>
              <dd>$0 a month, permanently</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd>In daily use</dd>
            </div>
          </dl>
        </header>

        <section className="prose-row">
          <div className="prose-section prose-row-aside">
            <h2>The problem was my own filing</h2>
          </div>
          <div className="prose-section">
            <p>
              I had about a hundred sites saved in Raindrop and I could not find any of them.
            </p>
            <p>
              Not because the tool was bad. Because saving a link takes two seconds and filing it
              properly takes two minutes, so I never did the second part. Six months of that and I
              had a folder called &ldquo;inspiration&rdquo; with ninety items in it, each one a
              title and a favicon, and no way to answer the only question I ever actually asked:{" "}
              <em>what was that site with the stat strip that scrolled sideways?</em>
            </p>
            <p>
              Every tool I tried had the same shape. They all assumed the person saving would also
              do the describing. Nobody does the describing.
            </p>
            <p className="case-point">
              So the filing has to happen without me. The whole interaction is one paste.
            </p>
          </div>
        </section>

        <section className="prose-row">
          <div className="prose-section prose-row-aside">
            <h2>The constraint that shaped everything</h2>
          </div>
          <div className="prose-section">
            <p>
              I gave myself a hard rule: this costs nothing to run, forever. No trials, no free
              tiers that expire, no card on file anywhere.
            </p>
            <p>
              That one rule made most of the architectural decisions for me, and it made them
              better than a budget would have. Screenshots run on free CI minutes instead of a $17
              a month screenshot API. The AI runs on a free tier that allows twenty requests a day
              per model, which turned out to be the most interesting design problem in the
              project. A limit that tight forces you to be honest with people about what is and is
              not happening.
            </p>
            <dl className="measure-grid">
              <div>
                <dt>Daily AI budget</dt>
                <dd>
                  60<span>requests, across three models</span>
                </dd>
              </div>
              <div>
                <dt>Cost of one saved site</dt>
                <dd>
                  2<span>tags, then typefaces</span>
                </dd>
              </div>
              <div>
                <dt>Screenshots</dt>
                <dd>
                  Free<span>unlimited CI minutes</span>
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="prose-row">
          <div className="prose-section prose-row-aside">
            <h2>The vocabulary had to be the one I already think in</h2>
          </div>
          <div className="prose-section">
            <p>
              The first version let the AI pick its own words and produced exactly what you would
              expect: <em>minimal</em>, <em>minimalist</em> and <em>clean minimal</em> all
              describing the same page. So the vocabulary became a closed, faceted list: what the
              site is for, what kind of page it is, what blocks are on it, and how it looks.
            </p>
            <p>
              The block list took two tries. Version one had Hero, Footer, Accordion, CTA Band.
              Every site ever made has a hero and a footer, so a tag naming only the family matches
              everything and finds nothing. I had written &ldquo;never tag it as just hero&rdquo;
              into the instructions from the very beginning and it never once worked.
            </p>
            <p>
              It took me far too long to see why. The instruction said one thing and the menu it
              was choosing from said another.
            </p>
            <p className="case-point">
              The instruction was arguing with the menu, and the menu won.
            </p>
            <p>
              Every value is family then variety now, and the families are the ones from the design
              system I work in every day. The words that come back are the words I would have
              searched for.
            </p>
            <div className="case-chips">
              <span className="chip chip-was">Hero</span>
              <span className="chip chip-was">Logo Wall</span>
              <span className="chip chip-was">Bento Grid</span>
              <span className="chip chip-now">Hero Carousel</span>
              <span className="chip chip-now">Logo Strip</span>
              <span className="chip chip-now">Card Bento</span>
            </div>
          </div>
        </section>

        <section className="prose-row">
          <div className="prose-section prose-row-aside">
            <h2>Colours are measured, not parsed</h2>
          </div>
          <div className="prose-section">
            <p>
              The obvious way to get a site&rsquo;s palette is to read its stylesheet. It does not
              work. A stylesheet declares thousands of rules the page never paints, and how often a
              colour appears in CSS says nothing about how much of the screen it covers.
            </p>
            <p>
              So Kivli opens the page in a real browser and weights every colour by the area it
              actually covers. Backgrounds minus whatever their children paint over them. Borders
              as perimeter times width. Text as <strong>ink</strong>, roughly 14% of the em square
              per character, because otherwise one paragraph outweighs an entire hero panel.
              Photographs are skipped on purpose: a palette taken from pixels reports the
              model&rsquo;s jumper in the hero shot, not the interface.
            </p>
            <p>
              Then the measurement broke on its own terms. One site&rsquo;s teal sat on a single
              newsletter button. By area it was invisible. By chroma it was the most deliberate
              colour on the page.
            </p>
            <dl className="measure-grid">
              <div>
                <dt>Share of painted area</dt>
                <dd>
                  0.0157%<span>against a 0.2% floor</span>
                </dd>
              </div>
              <div>
                <dt>Chroma</dt>
                <dd>
                  213<span>next colour down: 45</span>
                </dd>
              </div>
            </dl>
            <p className="case-point">Area is the wrong question to ask about an accent.</p>
            <p>
              A call to action is deliberately small and deliberately the most saturated thing on
              the page. So two colours can be readmitted from under the floor, but only when they
              are painted on something clickable <em>and</em> highly saturated. Both halves matter:
              without the first test it readmits every stray tint, without the second it readmits
              every dark grey button. That same site&rsquo;s dark grey search button is correctly
              still left out.
            </p>
          </div>
        </section>

        <section className="prose-row">
          <div className="prose-section prose-row-aside">
            <h2>The panel was right and my intuition was wrong</h2>
          </div>
          <div className="prose-section">
            <p>
              Kivli reports typefaces by role: headline, body and UI, accent. On one site I was
              certain it had made a mistake. The company has a typeface named after itself, and the
              panel had filed that face as chrome rather than as the interface face.
            </p>
            <p>It was right.</p>
            <dl className="measure-grid">
              <div>
                <dt>The face named after the company</dt>
                <dd>
                  1,119<span>characters, almost all footer legal</span>
                </dd>
              </div>
              <div>
                <dt>The face actually carrying the page</dt>
                <dd>
                  3,259<span>characters of body copy</span>
                </dd>
              </div>
            </dl>
            <p>
              <strong>A face&rsquo;s role comes from where it is set, and the footer counts.</strong>{" "}
              I keep this one in the notes because it is the clearest case of the measurement
              knowing more than I did, and it is worth remembering before &ldquo;fixing&rdquo; a
              result that looks surprising.
            </p>
          </div>
        </section>

        <section className="prose-row">
          <div className="prose-section prose-row-aside">
            <h2>Images are a library of their own</h2>
          </div>
          <div className="prose-section">
            <p>
              Half of what I save from a studio&rsquo;s site is not the site. It is the work on it: the identity system on a bus shelter, the packaging, the poster series. Saving the page as a website photographed the case study&rsquo;s layout and lost the pictures I actually came for.
            </p>
            <p>
              So images became a fourth library. Paste a project page and Kivli pulls every image off it, guesses which ones are the work with a free heuristic, then spends one AI request sorting and describing the lot. A picker shows its choices and I make the final call; anything left out is deleted from storage, so a page only ever costs space for what I chose.
            </p>
            <p className="case-point">
              A logo and that logo on a bus are two findings.
            </p>
            <p>
              That is why each image is its own card on a board rather than one card per project. Grouping still happens, on the image&rsquo;s own page, where the rest of the project sits underneath it. The project&rsquo;s paragraph is written once and shown there, instead of being copied onto every image it came with.
            </p>
            <p>
              The vocabulary is three facets. Industry and aesthetic are shared with websites, because Brutalist means the same thing on a billboard as on a homepage. Medium is its own: poster, packaging, signage, identity system. Words a designer would search for, from a closed list, for the same reason the block vocabulary is one.
            </p>
            <dl className="measure-grid">
              <div>
                <dt>Requests to sort and describe a page</dt>
                <dd>
                  1<span>however many images it has</span>
                </dd>
              </div>
              <div>
                <dt>Facets on every image</dt>
                <dd>
                  3<span>medium, industry, aesthetic</span>
                </dd>
              </div>
            </dl>
            <p>
              Two guards came from running it for real. A title is two to six words by instruction, and one came back as hundreds of words of looping filler, so anything past eight words is treated as that and replaced. And files are named by their content and cached for a year, because the free plan&rsquo;s limit on what a board of images can serve is the first one a library like this would hit.
            </p>
            <p>
              Two things it could not hold at first. A screenshot on my desktop had no page to paste, and case studies loop MP4s that a still frame records badly. Uploads go from the browser straight into storage on a signed link, because Vercel refuses a request over 4.5 MB and a retina screenshot of a long page is often bigger; the server only reads the file back to make the WebP. A batch of uploads is described in one request, like a page.
            </p>
            <p>
              Videos are kept as muted loops of up to 15 MB each, because the free plan&rsquo;s 1 GB holds every capture and every image too. On Jade Kuzak&rsquo;s Gemini page, three of the six loops were over that, and the picker says so rather than letting the page look as if it had none.
            </p>
            <p className="case-point">
              The server has no video decoder. Every browser is one.
            </p>
            <p>
              The board lays everything out by a still, and the AI can only look at one. Focus Lab&rsquo;s pages hand over a poster with every video; Cargo sites like Jade Kuzak&rsquo;s hand over none. Decoding video on the server would mean a large binary on a free function, so for a video with no poster the picker plays the stored file in the browser, draws a frame a second in, and sends that back as the poster.
            </p>
            <dl className="measure-grid">
              <div>
                <dt>Largest video kept</dt>
                <dd>
                  15 MB<span>of a 1 GB free plan</span>
                </dd>
              </div>
              <div>
                <dt>Largest request Vercel accepts</dt>
                <dd>
                  4.5 MB<span>so uploads go straight to storage</span>
                </dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="prose-row">
          <div className="prose-section prose-row-aside">
            <h2>Two progress bars, not one percentage</h2>
          </div>
          <div className="prose-section">
            <p>
              A hundred imported bookmarks is two hundred AI requests against a tier that allows
              sixty a day. &ldquo;How long until this is done&rdquo; has no honest answer.
            </p>
            <p>
              But it has two answers. Screenshots cost free CI minutes and finish in hours. Tags
              cost the scarce thing and finish over days. One bar averaging those is wrong about
              both.
            </p>
            <p className="case-point">
              All your screenshots are in. Tagging resumes at 12:05 AM.
            </p>
            <p>
              Keeping them apart is what lets the panel say that instead of saying{" "}
              <em>61%</em>. The import bar also does not pulse, unlike the capture bar it otherwise
              copies. The capture bar animates because it describes a minute you are watching. This
              one describes three days you are not, and a stripe sliding under a still fill would
              be claiming activity it cannot vouch for.
            </p>
          </div>
        </section>

        <section className="prose-row">
          <div className="prose-section prose-row-aside">
            <h2>A unit that lies about what it measures</h2>
          </div>
          <div className="prose-section">
            <p>
              I set the reading measure on the written pages to 74ch, which reads in the source
              like a 74 character line. A ch is the width of the digit zero, one of the widest
              glyphs in a proportional face.
            </p>
            <dl className="measure-grid">
              <div>
                <dt>What the source says</dt>
                <dd>
                  74<span>characters, apparently</span>
                </dd>
              </div>
              <div>
                <dt>What it actually fitted</dt>
                <dd>
                  102<span>characters of real prose</span>
                </dd>
              </div>
            </dl>
            <p>
              The measure is 34em now, about 75 characters, arrived at by setting a long paragraph
              and dividing its width by the width of 100 characters of actual text. Measured, not
              calculated. It is the small version of the lesson the whole project kept teaching me.
            </p>
          </div>
        </section>

        <section className="prose-row">
          <div className="prose-section prose-row-aside">
            <h2>The interface kept saying things that were not true</h2>
          </div>
          <div className="prose-section">
            <p>
              Switch from Resources back to Websites and, for half a second, a library of 44 saves
              said &ldquo;Start your library&rdquo; and &ldquo;0 sites&rdquo;. Each tab loads
              fresh when you open it, its list starts empty, and an empty list was being drawn as
              an empty library.
            </p>
            <p>
              Half a second sounds harmless. On the demo, in front of someone deciding whether to
              keep reading, it looks like a product that has just lost everything.
            </p>
            <p className="case-point">
              Nothing on screen yet is a different answer from nothing there.
            </p>
            <p>
              Each tab now waits for a real response before it says anything about what you have.
              Until then it shows a skeleton built from the real cards and rows, so nothing moves
              when they arrive, and a failed request stays loading rather than describing a
              library it never read.
            </p>
            <p>
              The filters had a quieter version of the same fault. Two columns put each count at
              the far edge, so Landing&rsquo;s 31 sat nearer Homepage&rsquo;s checkbox than its
              own word, and the list offered tags with nothing filed under them, each one a
              promise of results that did not exist. They are pills now, each holding its own
              count, and a tag is not offered until something carries it.
            </p>
          </div>
        </section>

        <section className="prose-row">
          <div className="prose-section prose-row-aside">
            <h2>Two redesigns, used side by side</h2>
          </div>
          <div className="prose-section">
            <p>
              Once the product worked I wanted it to look like it did. Rather than redesign in
              place, I built two alternatives next to the version that shipped: Elevated, an
              ambitious exploration, and Refined, a quieter one. All three ran on the same data,
              and I switched between them while actually using the app, not while looking at
              screenshots.
            </p>
            <p>
              Refined won, and then it took four things from Elevated that only showed their worth
              in use: capsule buttons, a shaded side panel on a site&rsquo;s page, the viewer&rsquo;s
              controls on one row, and a search bar that stays put while you scroll. A second pass
              took Elevated&rsquo;s near-black palette and its type hierarchy. The borderless
              cards, the heavier shadows and the tabbed inspector stayed behind.
            </p>
            <p>
              My favourite detail came from a bug. Elevated forgot to exclude the remove button on
              a tag from a rule that turned every button into a pill, so each tag got an
              accidentally generous &times;. It was the easiest target in the panel. Refined has it
              on purpose.
            </p>
            <p>
              The original is kept, reachable, for exactly this page. The new design is a layer
              that applies only where a page is marked for it, and the original is the absence of
              that mark, so no new rule can reach it. Then I checked rather than trusted.
            </p>
            <dl className="measure-grid">
              <div>
                <dt>Pages fingerprinted</dt>
                <dd>
                  4<span>every element&rsquo;s style and box, hashed</span>
                </dd>
              </div>
              <div>
                <dt>Differences in the original</dt>
                <dd>
                  0<span>before, during and after the redesign</span>
                </dd>
              </div>
            </dl>
            <p>
              <a className="prose-link" href="/demo-original">
                The original design &rarr;
              </a>
              <br />
              <a className="prose-link" href="/demo-elevated">
                The exploration it borrowed from &rarr;
              </a>
            </p>
          </div>
        </section>

        <section className="prose-row">
          <div className="prose-section prose-row-aside">
            <h2>The portfolio link is the real app</h2>
          </div>
          <div className="prose-section">
            <p>
              The first public demo was the share page, a read-only grid of screenshots. It showed
              the library and none of the product. What makes Kivli read as software is the
              search, the filters, the view switches and a site&rsquo;s own page, and rebuilding
              all of that read-only would have meant a second copy of the app that slowly stops
              matching the first.
            </p>
            <p>
              So the demo link hands a visitor a signed pass that the server reads as a demo
              account, and one rule at the door refuses every change it tries to make.
            </p>
            <dl className="measure-grid">
              <div>
                <dt>Routes that can change data</dt>
                <dd>
                  39<span>saving, tagging, sharing, deleting</span>
                </dd>
              </div>
              <div>
                <dt>Rules guarding them</dt>
                <dd>
                  1<span>at the door, not one per route</span>
                </dd>
              </div>
            </dl>
            <p>
              It is deliberately not a real login. A real session handed to strangers could be
              pointed at the database directly, around the app. A pass only this server can check
              leaves nothing to go around.
            </p>
            <p>
              Saving is the one thing a demo has to show and the one thing it cannot do for real,
              because every save spends my own twenty-a-day AI budget. So Add is staged: the
              address is locked to ramp.com, and a twelve second bar plays before the card
              lands. Every screenshot and tag it reveals is real output from a real
              save.
            </p>
            <p className="case-point">
              The tour says what is staged, once. After that, every word is the app&rsquo;s own.
            </p>
            <p>
              It used to say so everywhere: a banner, a note under the field, a disclaimer in the
              progress bar, a card for a save you had already used. Each was honest, and together
              they kept pulling you out of the thing you had come to see.
            </p>
            <p>
              Visuals were the odd one out: the demo dropped the images straight on the board and skipped the choosing, which is most of what that save is. It opens the real picker now, with the ten images one real read of an Uber case study found. The AI ticked eight and left two thumbnails for other projects alone, and whatever a visitor ticks is what lands.
            </p>
            <p>
              First-time visitors get a seven-stop tour that ends by opening Add, and their visits
              are counted under their own path, so I can tell a stranger from myself.
            </p>
          </div>
        </section>

        <section className="prose-row">
          <div className="prose-section prose-row-aside">
            <h2>Handing the library to someone else&rsquo;s AI</h2>
          </div>
          <div className="prose-section">
            <p>
              A product designer friend put it simply: the research happens in Kivli, and then the
              work happens in an AI chat, and nothing carries one into the other. Gathering a
              project&rsquo;s references into a collection was only half useful if they stayed
              there.
            </p>
            <p>
              So every save and every collection has a Copy for AI button. It produces a plain
              Markdown file, which every model reads, and a download beside it for dropping the
              same file into a project folder. I did not build &ldquo;Open in ChatGPT&rdquo;.
              Those links carry the whole text in the address, which a collection outgrows, and
              they pick the reader&rsquo;s model for them.
            </p>
            <p>
              The interesting part was what to say at the top. Not a product pitch, and not a
              prompt, because the reader brings their own question. What a model actually needs is
              how far to trust each part: the colours and type were measured in a real browser,
              the tags and summary were written by a model, and the notes are mine.
            </p>
            <p className="case-point">
              A model that knows which lines were measured weighs a note above a guess. One that
              doesn&rsquo;t treats them as equals.
            </p>
            <dl className="measure-grid">
              <div>
                <dt>AI requests per copy</dt>
                <dd>
                  0<span>rendered from what is already known</span>
                </dd>
              </div>
              <div>
                <dt>A six-item research collection</dt>
                <dd>
                  3,885<span>words, dated, with what they share up top</span>
                </dd>
              </div>
            </dl>
            <p>
              Every file says when it was made, and the same thing always downloads under the same
              name, so a fresh copy replaces a stale one instead of sitting beside it. What text
              cannot do is carry a picture: the screenshots are links, and most chat apps will not
              open a link to look. That is the case for the next step, a connection an AI can
              search directly and see the images through.
            </p>
          </div>
        </section>

        <section className="prose-row">
          <div className="prose-section prose-row-aside">
            <h2>Letting the AI look for itself</h2>
          </div>
          <div className="prose-section">
            <p>
              Copying fixed the carrying, and showed what was still missing. The question a
              designer asks halfway through a project is rarely &ldquo;here is my collection&rdquo;.
              It is &ldquo;have I saved a pricing page like this?&rdquo;, and answering that means
              the AI has to be able to look.
            </p>
            <p>
              So Kivli is now an MCP server, the open standard Claude, ChatGPT and most coding
              tools use to reach outside data. Connect an AI once and it can search the library,
              open a save, read a collection and find things like the one in front of it.
            </p>
            <p>
              Images travel with the answer. A site comes back with the top of its screenshot
              attached, and the rest of the page is cut into numbered sections the model asks for
              one at a time. A full page handed over whole gets squeezed to a postage stamp, which
              is the same lesson the tagging learned from Gemini.
            </p>
            <p>
              &ldquo;Similar&rdquo; is not a model&rsquo;s opinion. It ranks by shared tags, which
              are a curated vocabulary, then by shared typefaces, and every result says what it
              shares. No request is spent, and the answer can be checked.
            </p>
            <p>
              Signing in is Supabase&rsquo;s job. Its OAuth server issues and refreshes the
              tokens, and Kivli&rsquo;s part is one consent page that says what the app will and
              won&rsquo;t be able to do. Disconnecting it signs the app out on its very next call,
              which I tested rather than assumed.
            </p>
            <p className="case-point">
              The library stopped being somewhere you go, and became something your tools can ask.
            </p>
            <dl className="measure-grid">
              <div>
                <dt>Tools an AI can call</dt>
                <dd>
                  11<span>seven that read and four that add</span>
                </dd>
              </div>
              <div>
                <dt>Added to the monthly bill</dt>
                <dd>
                  $0<span>on the same free tiers as everything else</span>
                </dd>
              </div>
            </dl>
            <p>
              Reading came first, and writing was the obvious other half. The research happens in
              the chat. After twenty minutes comparing typefaces with an AI, the two you settle on
              should not need copying out by hand. So a connected AI can now save websites and
              resources, make a collection and file things into it, all from one sentence:
              &ldquo;add these three sites to a new collection for the Acme project&rdquo;.
            </p>
            <p>
              It adds and nothing else. No tool deletes, edits or retags, so a misread request
              leaves something to tidy up rather than something to recover. A save from a chat runs
              the same code as one from the Add box. I moved that code out of the app&rsquo;s
              routes so there would only be one copy of it. Ask for more than three sites at once
              and the rest join the import queue, because the free AI tier allows about ten saves a
              day. A tool that ignored that would be promising tags it could not deliver.
            </p>
            <p>
              The first font I saved this way came back titled &ldquo;Google Fonts&rdquo;. The page
              calls itself &ldquo;Inter - Google Fonts&rdquo;, and the title cleanup keeps the
              site&rsquo;s half of that. The AI already knows which font it was asked to save, so
              the tool now takes a title from it.
            </p>
            <p>
              The demo library still has its own address with no sign-in, so anyone can point their
              own AI at it and try. It stays read-only because the four tools that write are only
              given to a signed-in owner.
            </p>
          </div>
        </section>

        <section className="prose-row">
          <div className="prose-section prose-row-aside">
            <h2>Letting people change the question</h2>
          </div>
          <div className="prose-section">
            <p className="case-point">
              A tag answers a question. The hard part was letting someone add one without letting them ruin the answers.
            </p>
            <p>
              The tags page was every word in the library as a full-width row. 158 rows, three buttons each, 9,830 pixels of scrolling, and nothing saying how often a tag was used or which library it was for. Then someone on LinkedIn asked about sorting a library in a way that wasn&rsquo;t there, and the question underneath it was whether the groups should be mine to choose.
            </p>
            <p>
              The obvious fix was a tab per library. The data said no. Aesthetic is shared, and in my own library 380 of its 490 uses are on visuals, so merging two words under a tab called Websites would have changed three hundred visuals without saying so. The groups are a list on the left now, and each one says where a change will reach, with one group&rsquo;s tags beside it.
            </p>
            <p>
              Merging was a dropdown. I wanted to drag one tag onto another, like one folder into another, and that only works if both are on screen, which is why the rows became small tiles. Dragging one tag onto another means merge in Apple Photos and nest in Evernote, so it always asks, says exactly how many saves are involved, and lets you keep either name or type a new one. Selecting does the same thing for a phone or a keyboard.
            </p>
            <p>
              A merge also stays merged. The AI used to be free to propose the word you had just merged away. It&rsquo;s remembered now, and means the tag you kept. Testing the undo found one that had never worked: it brought the word back without any of the visuals that wore it. Every merge is now undone to a library that matches the one before it, link for link.
            </p>
            <p>
              A group of your own is a name, some tags, and the libraries it&rsquo;s for. My first form also asked for the question the group answers, and whether the AI or only you would fill it in. I had read one sentence of it as the most important on the page, and the first person to use it froze there. The AI turned out not to need it: of the same sixteen sites, with the name and tags alone, thirteen came back the same and the other three were close calls. It tags new saves unless you ask it to go back, and going back sends sixteen pictures in one request, forty minutes apart, so a day of it still leaves room to save things. I checked one real batch against the pictures and all sixteen held up. You can hide any group and get it back as it was. And there are five, because every group is another question on every save and another section in every filter. Asking for a sixth shows you the five you have and how much you use them, which is the moment to decide whether one of them earned its place.
            </p>
          </div>
        </section>

        <section className="prose-row">
          <div className="prose-section prose-row-aside">
            <h2>The details I&rsquo;m still pushing on</h2>
          </div>
          <div className="prose-section">
            <p>
              None of these is a story on its own. Together they are most of the difference between a tool that works and one that feels finished, so I keep them written down: what looked wrong, what was actually wrong, and what changed.
            </p>
            <h3>A blurry logo was a rule, not a file</h3>
            <p>
              Intercom&rsquo;s mark looked soft in the header. It wasn&rsquo;t a bad image: Kivli picked a site&rsquo;s icon by whether it loaded, and Google&rsquo;s only Intercom icon is 48 pixels, drawn here at 88 on a sharp screen. Asking for a bigger one changes nothing, because Google quietly sends the size it has. Now every candidate is measured and the first one big enough wins, a site with no large icon anywhere keeps its sharpest, a round mark is scaled to meet its circle, and a site with no icon at all gets its initial on a colour of its own. A script re-asks for every save whenever the rule changes.
            </p>
            <h3>One tooltip, drawn above everything</h3>
            <p>
              Some controls had a styled grey pill and most had the browser&rsquo;s own label, which waits a second and a half and looks different on every screen. The pill could not simply be copied everywhere: on a card it was clipped by the card&rsquo;s rounded edge. It is now one piece that draws on top of the whole page, used by about forty controls.
            </p>
            <h3>Copy and download are one control</h3>
            <p>
              Every save and collection had Copy for AI and, beside it, a bare download icon with nothing holding it. The first fix made them one capsule with two targets inside it, the label copying and an arrow opening a menu, and two things to press in one shape was one too many. It is a single button now, Export for AI, opening a menu with Copy and Download, and no tooltip, because the menu says what each does. The menu is drawn above the whole page, because in the image viewer the panel it sat in cut its left half off.
            </p>
            <h3>A strip that sat off-centre by four pixels</h3>
            <p>
              The tag strip under the search measured 12 pixels above and 8 below on Websites, and 12 above and 18 below on Resources, whose view controls also lived on a different line from every other tab&rsquo;s. The first fix set both to 12 and was still wrong to the eye: I had measured to the strip, which carries 8 pixels of padding under its pills so a scrolling row is never clipped. Measured to the pills, the gap below was 20. It is 12 above and below the pills now, on every tab, and the rule says measure what you can see.
            </p>
            <h3>Descenders lost to an animation</h3>
            <p>
              The rolling line on the home page is clipped to its row so the incoming line can&rsquo;t swing through the one below. The clip cut the tails off every y and p. Measured, those tails end 0.05em past the line box, so the clip now allows 0.08em.
            </p>
            <h3>Filters that could only narrow to nothing</h3>
            <p>
              On the image board, picking Signage and then Editorial returned nothing, because it asked for images tagged both. The convention, and what the other libraries already did, is any of the chosen tags within one group and all of the groups together.
            </p>
            <h3>Labels that changed width</h3>
            <p>
              The selected tab went bold, which made its label wider and nudged every tab after it sideways. They all share one weight now; the fill says which one you are in.
            </p>
            <h3>A finished job that looked unfinished</h3>
            <p>
              The import panel was still showing a batch from weeks earlier, two full bars under a gradient band that read as a third bar. A finished batch now stays for the day it finishes and then goes.
            </p>
            <h3>A drop target that refused the drop</h3>
            <p>
              The Add menu offered Upload Images for a visual, in a pill 32 pixels tall, and a screenshot dragged onto it was not taken. Nothing was closing the menu. The button had never been told to accept a drop: a browser refuses a file anywhere the page doesn&rsquo;t claim it, and only the board behind the menu did, only while that tab was open. It is a box now, 168 pixels tall, that takes the drop and lights up as a file crosses it, and a near miss no longer opens the file in place of the app. The progress moved as well. It sat inside the menu, the one save that kept its menu open, so an upload now closes it and reports in the same panel every other save does. The bar there is the bytes actually sent, and once there is no figure to give it stops giving one.
            </p>
            <h3>Uploading a component</h3>
            <p>
              The first real use of image uploads, for Visuals, raised the next question: a screenshot of one good pricing table is a component, and the only way to save one was to capture a whole page and crop it. An uploaded image now joins the same list a captured page waits on, already ready to crop, so the crop tool, the list and Discard needed no second version. What is different is that cropping is optional. A screenshot is often already just the component, so there is a button to use it as it is, and one to keep a whole batch.
            </p>
            <p>
              Doing it turned up a gap. Websites, resources and visuals all wait in line when the AI is too busy to describe them. Components never did: one saved on a busy day stayed untitled until I noticed. They share the same line now, uploaded or not.
            </p>
            <h3>Three rows you couldn&rsquo;t choose between</h3>
            <p>
              The list of AI apps with access showed Claude three times, because adding the connector again records a new approval. My first fix added a paragraph explaining that and a time on each row, and two of the three times were the same. Explaining a confusing list is not fixing it. It is one row per app now, with its number of approvals and one Disconnect for all of them, and it stays out of the way until something is connected.
            </p>
            <h3>A features page telling an old story</h3>
            <p>
              The features page still opened with pasting a URL, and filed 37 cards by topic, so components had one and nobody could tell there were four kinds of thing to save. The obvious fix was to group it by kind. I sorted the list first, and 20 of the 37 belonged to no single kind, so they would have been repeated four times or dropped. It leads with the four kinds now, then what each does, then what works across all of them, in 28 cards. One claim had quietly become false on the way: that everything the AI writes waits for review.
            </p>
            <p>
              The first version of that layout did too much. Headings sat in a sticky column that went empty once you had read them, four jump cards repeated the headings below, and a panel at the end offered to take you back to your library, which the logo already does. It is a heading, a line and the cards now, with a lead of three lines at most.
            </p>
            <h3>A component that moves</h3>
            <p>
              The next thing I tried to upload was a screen recording, because some components are only worth saving for how they move. A clip is kept whole, so there is no crop to offer and the page says so rather than showing a control that does nothing. Its card shows one frame with a play mark; its own page plays the clip, muted and looping.
            </p>
            <p>
              A .mov is mostly a label. The screen recordings on my Mac are all H.264 inside, which every browser plays, so nothing has to be converted: the file is relabelled as an MP4 without touching the picture. What is inside can also be HEVC or ProRes, which often will not play in Chrome or Firefox, so the file is read before a byte of it is sent, and a refusal says which format it is and which menu in QuickTime Player fixes it. The same pass takes out the sound, down to its bytes, and whatever else a phone or a Mac writes beside the picture, because the stored file sits at a public address and a voice in the room is not part of a component.
            </p>
            <p>
              The limit is 25 MB, which is about a minute of a recorded window or 24 seconds of a whole retina screen, measured off real recordings. The AI never sees the video. The browser draws five stills across it and sends them as one request, told they are one clip in order, which is how a description can say that a card slides right and grows. On a test clip that did exactly that, it came back as an expanding card and tagged as one.
            </p>
            <h3>A demo that promised a save it didn&rsquo;t have</h3>
            <p>
              The demo is a copy of my library, so it goes stale quietly. Its component Add replayed a block I no longer had: the bar ran, said it was saved, and nothing appeared. Visuals had never been turned on there at all. The demo now has all four kinds, each with its own staged save, and the script that fills it says so when one has nothing to replay. Filling it showed me something worse. The copy shares its image files with my library, so deleting a site would have taken its screenshots out of the demo too. A file is now only deleted once nothing else uses it.
            </p>
            <h3>A field wearing the browser&rsquo;s clothes</h3>
            <p>
              The address field in Add looked heavier than everything around it. It had never been given a background, so in dark mode the browser filled it with its own grey, inside a border at full strength that looked the same whether you were in it or not. It now wears the drop box&rsquo;s fill and edge, with a lighter line when you click in.
            </p>
            <h3>A search that couldn&rsquo;t find the client</h3>
            <p>
              I saved Uber&rsquo;s rebrand, searched for Uber, and found nothing. Each image is titled for what is in it, like a bus stop sign, and the client&rsquo;s name lives on the project it came from. Search now reads the project&rsquo;s name as well, on the board, across tabs and from a connected AI.
            </p>
            <h3>A queue that was never on time</h3>
            <p>
              Imports were meant to move every fifteen minutes. Looking into one slow save, I counted the actual runs: three to five a day, a typical gap of four and a half hours, and one of ten and a half. GitHub starts scheduled jobs when it has room. Every run had succeeded, so nothing looked broken. The schedule lives in the database now, still free, and each run leaves a note of when it happened.
            </p>
            <h3>A post that credited LinkedIn</h3>
            <p>
              I saved a motion designer&rsquo;s LinkedIn post and the app got two things wrong at once. It said the work was by LinkedIn, and what looked like the video was only its preview picture, with the play button painted on. A post is now read as a post: the credit is the person, linking to their profile, and the clip itself is kept, so it&rsquo;s still there if they delete it. The page also carries other people&rsquo;s posts underneath, so only the first one is read, or someone else&rsquo;s work would be saved under their name. The credit can be edited by hand too, for the platforms that can&rsquo;t be read.
            </p>
            <h3>The AI was judging clips by their cover</h3>
            <p>
              An uploaded clip gets five stills, because the browser that uploads it can open it. A clip saved from a link got one, its cover, and the cover of that LinkedIn post was a plain blue gradient, so its description was about gradients. Linked clips are now looked through in the picker before the AI is asked, in the same single request. Clips saved earlier get theirs the next time you press Regenerate.
            </p>
            <h3>One busy model stopped the rest</h3>
            <p>
              Three free AI models stand behind every description, each with its own daily allowance. The app moved to the next one when a model ran out, but not when it was busy. While I was saving a clip, the first had run out, the second was overloaded, and the third was never asked. A busy model now gets one more try before the next takes over, all inside the minute the server allows.
            </p>
            <h3>Every clip says what it is</h3>
            <p>
              Clips were tagged by subject, so there was no way to pull up just the motion work. Each one is now tagged Video when it was filmed and Motion Graphics when it was designed. The AI picks which of the two, and the app makes sure there is one, because a rule I&rsquo;d have to check isn&rsquo;t a rule.
            </p>
            <h3>When a page won&rsquo;t let it in</h3>
            <p>
              A studio&rsquo;s case study wouldn&rsquo;t save because its site turns away anything that isn&rsquo;t a person at a browser. I tried a bookmark that read the page from my own tab, and took it out the same day: setting it up was more work than the paste it replaced. Pasting the link is still the whole workflow. When a page refuses, the same screen says so and takes the images there, dropped or pasted, filed under the link with the studio&rsquo;s name already filled in to correct.
            </p>
            <h3>A button where the browsing happens</h3>
            <p>
              Pasting a link means leaving the page you found. Raindrop had a button in the browser, and that was the habit I had to replace. Kivli has one now: press it on any page, choose what to save it as, file it in a collection and carry on. Saving runs behind the panel, because the panel is gone the moment you click back into the page, so a save you walk away from still finishes and the icon says how it went.
            </p>
            <p>
              Three things came out of testing it. The collection list opened in the flow and made the panel 708 pixels tall, past the 600 Chrome allows, so Save dropped off the bottom; it floats inside the panel now. A folder you choose yourself is left alone, where the AI used to add up to two of its own beside it. And the panel says when you already have the page, which turns a second save into filing the first one.
            </p>
            <p>
              That version still couldn&rsquo;t save the one case study I&rsquo;d built it for. It asked Kivli&rsquo;s server to read the page, and the page was blocking Kivli&rsquo;s server. The panel now reads the page itself, from the tab that already has it open, and lists its images to tick. Only what&rsquo;s ticked leaves the browser. A clip is the exception: something has to draw frames from it for the AI, so those finish in Kivli&rsquo;s own picker, already ticked. Component can photograph the screen as it stands, which is the only way to keep something that needs a sign-in or an open menu.
            </p>
            <p>
              Testing that found an image that loads as you scroll being thrown away for its size, because what it had so far was a one-pixel placeholder.
            </p>
            <p>
              The first time I used it, the button was gray and the panel said Chrome wouldn&rsquo;t allow it on that page. It was nothing to do with the page. Chrome had picked up the new panel and gone on running the old permissions, and my error message blamed the only thing it could see. The panel checks its own version first now and offers to finish updating. I also took out a second button that asked Kivli to read the page instead, because it failed on exactly the pages the first one was for.
            </p>
            <h3>Writing down what it does with people&rsquo;s data</h3>
            <p>
              The Chrome Web Store needs a privacy policy, and writing an honest one was a review in itself. Websites are photographed by a free job on a public code repository, and its public log printed the address of everything anyone saved. The address is hidden from the log now. The free AI plan also lets Google learn from what it&rsquo;s sent, so the page says so and says not to save anything confidential.
            </p>
            <p>
              Checking the page line by line against the code found a claim that wasn&rsquo;t true: deleting a component left its screen grab stored. It goes now.
            </p>
            <h3>Cropping looked like the home page</h3>
            <p>
              Cropping a component happened on the dashboard, under the headline and the tabs, so a step in saving something looked like going home. It has its own page now, with the same three beats as picking images: a loading bar over grey shapes, the thing to choose from, then the result. The box had a fault too. It was measured in screen pixels once, when the image loaded, so zooming or resizing left it working to a size the image no longer was. It is kept as a share of the image now, which is right at any size.
            </p>
            <h3>The tags page, with room to aim</h3>
            <p>
              The first version of this page did the job and looked unfinished. The title, the list and the tags sat almost on top of each other, six tags across, with Hide and Edit at the far edge of the screen from the group they change. The list and the tags each have a holding shape now, the page opens with room under its title, the two buttons sit beside the group&rsquo;s name, and there are never more than four tags across at any width. The longest group grew from 1,984 to 3,063 pixels for it, which is worth it when the thing you do there is aim.
            </p>
            <p>
              Then I kept using it. Groups used on more than one library had sat under a heading called Shared, which was accurate, and which I read past every time. The list follows the app&rsquo;s own tabs now, so Industry appears under three of them, and what keeps that honest is the dialogs: deleting SaaS from Websites says it comes off 37 websites, 3 components and 44 visuals. Hiding asks whether you mean this tab or all of them. Every account starts with about 150 words for the AI to choose from, because left to invent its own it calls the same thing Minimal, Minimalist and Clean. I had been showing them, which meant a new library opened full of tags nobody had put there. They&rsquo;re the AI&rsquo;s words now, and one becomes a tag the first time a save wears it. Renaming one also turned out not to reach the AI, which had gone on reading the old name. It can propose a word when none fits, and a first try at that for industries tagged a fish shop&rsquo;s whole identity project Seafood Market, where Hospitality had been right. Asked for a sector rather than an industry, it left Hospitality alone and still offered Energy for a reactor company on a list that had no such word. And the tag you drag is the tag itself, tilted.
            </p>
            <h3>Every button, hovered on purpose</h3>
            <p>
              The Save button went white on white when you pointed at it, and it wasn&rsquo;t the first. Instead of looking for the next one, I had a script force the hover state on every control it could reach, on every page and dialog, in both themes, and measure the contrast. It found that one at 1.12 to 1, a Delete that turned grey, a disabled Merge that reacted, and a handful with no hover at all. After the fixes it finds nothing under 4.5 to 1.
            </p>
            <h3>A design system that reads the app</h3>
            <p>
              Changing a grey meant finding it. I wanted the whole design in one place, the way Figma variables do it, but a Figma file would have been a second copy of the truth and the first one to go stale. So it&rsquo;s a private page inside the app that reads the app&rsquo;s own styles as it opens. Every color, text style, corner and shadow is on it with how often it&rsquo;s used, and every control in every state, light beside dark. Changing a value there changes the whole app, in my browser only, until I copy the changes out or reset them.
            </p>
            <p>
              It found its own gaps, because it compares each state with the one at rest. There are 19 that look the same: most buttons have no disabled style, and text fields don&rsquo;t react to the pointer. It also counted 29 text sizes and 20 pairs of colors you couldn&rsquo;t tell apart. The page came first, before any fix, so they could be decided together instead of one screen at a time.
            </p>
            <p>
              The missing states went first, because adding them changes nothing at rest. Filling them in turned up a difference I hadn&rsquo;t drawn: a button that can&rsquo;t be pressed and one that&rsquo;s busy had always looked alike. One fades now. The other keeps its label readable and breathes, because &ldquo;Re-capturing&hellip;&rdquo; can stand for a minute. A form that says what&rsquo;s wrong now marks which field. One of the 19 wasn&rsquo;t a gap. The tab you&rsquo;re already on still doesn&rsquo;t react to the pointer, because pressing it does nothing.
            </p>
            <h3>Colors in three tiers</h3>
            <p>
              Every color was a hex written straight into the job that used it, so one grey sat under two names and dark mode was a second list of hexes. The usual answer is three tiers: raw colors, the jobs they do, and the components that use them. Kivli has the first two now. Every color is written once, in a scale named for how light it is, so 1000 is white, 17 is nearly black, and two greys a few points apart look a few points apart. The jobs point at those, and dark mode points the same jobs at other steps. The third tier stays small on purpose. With one brand and no component library, a component&rsquo;s own style already is that layer, and a token for every property would be hundreds of names nobody reads. Nothing on screen moved: a script read the color of every element on fourteen screens in both themes, before and after, and all 4,222 matched.
            </p>
            <h3>List rows that stopped lining up</h3>
            <p>
              In list view the tags sat a little to the right of the text and short of the picture&rsquo;s bottom edge, with the empty space left underneath them. A rule I&rsquo;d written for cards was outweighing the one for rows. The tags now start where the summary starts and end where the picture ends, so the loose space falls between them. Checking it on a phone turned up something worse: the buttons sat on top of the titles, and the four tabs ran the page off the side. Both have their own phone layout now.
            </p>
            <h3>Twenty-nine text sizes that were thirteen</h3>
            <p>
              The page said 29 text sizes. A script that opened every screen and read what was drawn said 13. The rest belonged to the two older designs and the written pages, which keep a reading scale of their own. Thirteen was still too many. An introduction under a page&rsquo;s title was 14, 15 or 17 pixels depending on the page, a main button was 13, 14 or 15, and a site&rsquo;s name was two pixels bigger than every other title.
            </p>
            <p>
              There are nine now, each named for its job, and the names are what the styles use. 276 hand-typed sizes point at one. Eleven pixels went altogether, which is where every tag on a card was set, so those are easier to read. The frozen designs use the same names with their old numbers, and a check of every piece of text in the Original, before and after, found none that moved.
            </p>
            <h3>A save that looked broken</h3>
            <p>
              Saving a link I already had did nothing at all. The app had noticed and written a message, but at the top of the page, behind the box I was typing in. Now the box itself says it&rsquo;s already saved and offers to open it. The same goes for a website page I already have; another page on the same site still saves. A page I&rsquo;ve cut components from before offers two answers instead, crop another from the capture I have or take a new one, because one page can hold several blocks worth keeping. It took four tries to look right. A red line read as an error, which it isn&rsquo;t. A loose line read as a stray. A solid amber block was heavier than the button under it. What stuck is a faint amber wash with the icon in its own square, tucked in the top-left corner. That&rsquo;s the app&rsquo;s notice now, for anything worth knowing that isn&rsquo;t wrong. The two answers under it split the box&rsquo;s width, and both are the same weight. The orange one looked bolder and more spread out than the grey one, and finding out why turned up a bug older than the note: buttons never picked up the app&rsquo;s typeface. The browser set them in Arial, which comes in regular and bold and nothing between, so one label was too light and the other too heavy. Now every control uses the app&rsquo;s own face at one middle weight.
            </p>
            <h3>One button, three kinds</h3>
            <p>
              With the text agreeing, the controls that didn&rsquo;t stood out. A script read the corners, height and fill of every button on every screen, and found a dozen still in the first design&rsquo;s square shape, among them the Add popover&rsquo;s Submit, Import and Sign in. Every button is now a capsule of one of three kinds: solid for the one thing a screen is for, filled grey for the rest, small inside a row or a panel. The review queue&rsquo;s ticks were the browser&rsquo;s own, which looked like something else in dark mode. There is one tick now, with a state for a list that is partly picked.
            </p>
            <h3>Fewer greys</h3>
            <p>
              Light mode had seven greys between the page and the borders, a shade or two apart, and text had five. Four of them now point at another, so a chip and a field are one grey, body copy is the title&rsquo;s ink, and the faintest text, which failed contrast on a chip, is the muted grey. Two more moved a shade in light mode only, because dark mode needs them apart. I rendered the draft on six screens in both themes before writing any of it, and the version that shipped matches that draft to the pixel.
            </p>
            <h3>A phone, looked at properly</h3>
            <p>
              I&rsquo;d mostly been designing at a desk, and the first real look on my phone showed it. Three rows of controls sat between the search box and the first save: the tag strip, the view switch, the sort menu. On a phone that&rsquo;s a control panel with a library under it. Now a phone gets the search box and a Filters button, and Filters opens with sort and view at the top, above the tags. Two other things turned out to be iPhone habits rather than my design. Filters was blue because the button never named a colour, so Safari used its own. And after saving a link the whole page sat zoomed and cropped, because an iPhone zooms in on any text field set smaller than 16px and doesn&rsquo;t zoom back out. Every field is 16px on a touch screen now. There&rsquo;s more to do on mobile; this is where it starts. A second pass went through every other screen at phone width. The notifications panel ran off the left edge, visuals showed one huge tile per row, a resource&rsquo;s summary was squeezed into a ribbon beside its buttons, and a long title was cut off mid-word because a one-line field can&rsquo;t wrap. All four are fixed. And on an iPhone, anything you tapped stayed highlighted, because Safari keeps the hover state until you tap somewhere else. Hover effects now only happen with a real mouse or trackpad. Visuals got the same scrutiny: on a phone the lightbox lost its close and Details buttons above the top of the screen, because Safari counts the space under its own bars as part of the page. Its arrows now sit side by side at the foot of the screen, in the same place whatever the picture&rsquo;s height, a swipe works too, on clips as well as stills, and the board shows just the pictures, with no titles or buttons on top. A resource summary that&rsquo;s cut off gets a small More link instead of making you open Edit to read it.
            </p>
            <h3>Testing with the worst data instead of the best</h3>
            <p>
              Every screen in Kivli had been designed against my own library, which is kind data: short names, one language, tags that fit. So I fed it the worst realistic data instead, a site called Aleksandra Wiśniewska-Kowalczyk Architekci, a domain with no spaces in 64 characters, a German compound, a Japanese and an Arabic name, a single tag wider than its card, a library of 1,284 saves, and looked at every screen on a phone and a desk. The worst find had nothing to do with the data. On a phone the review queue gave each row&rsquo;s text 0 pixels: a tick, a 180-pixel picture and a button took the whole width. It had never shown, because the demo&rsquo;s queue is empty. The rest did come from the data. Long domains and file names pushed the page sideways on a phone. A site with no name had a blank title on its own page while its card showed the domain. A card whose one tag was long said only &ldquo;+1 more&rdquo;. A badge for &ldquo;Đặng&rdquo; showed an N, because the letter was picked from plain A to Z. Counts read 1284. A group name at its 30-character limit pushed its count off the list, and nothing had a length limit except group names and display names. All fixed, each re-measured after: nothing past the edge of any screen at either width, the queue&rsquo;s text 324 pixels wide, and the badge now Đ. The switch that does this stays on the dev server, so every layout change can be checked against the worst case before it ships.
            </p>
            <h3>Two kinds of waiting that weren&rsquo;t needed</h3>
            <p>
              Every tooltip waited a quarter of a second, which is right for the first one and wrong for the fifth: reading along a row of icons cost 250ms an icon. Now only the first waits, and the rest appear at once while you keep moving between controls. And menus appeared in a single frame, out of nowhere. They now grow out of the button that opened it, 150ms from slightly smaller, starting fast and settling, from whichever corner the button is on. Closing is still instant. The search suggestions don&rsquo;t do this, because they open every time you click into the field, and something you see that often shouldn&rsquo;t move.
            </p>
            <p>
              Still open: Intercom stays slightly soft, because no bigger version of its mark exists anywhere. Case studies&rsquo; looping videos are confirmed on the live app, and uploading your own images is live too. Importing components and visuals from a bookmarks file, uploading a component or a clip, the browser button, tag groups of your own and the design system page still have to be proven there.
            </p>
          </div>
        </section>

        <section className="prose-row">
          <div className="prose-section prose-row-aside">
            <h2>What I deliberately did not build</h2>
          </div>
          <div className="prose-section">
            <h3>Drag and drop folders</h3>
            <p>
              A folder here is a tag, so one item can sit in two of them and the AI can file it on
              save. Real folders force a choice the library does not need to make, and drag and
              drop buys only re-tagging, which is already one click.
            </p>
            <h3>Sharing a single resource</h3>
            <p>
              A resource <em>is</em> a URL. Sharing one is sending that URL. A share page wrapping
              one link is a redirect with branding on it.
            </p>
            <h3>A flat tag input</h3>
            <p>
              It is a nicer interaction and it loses the faceting, which is the most important
              structural decision in the product.
            </p>
          </div>
        </section>

        <section className="prose-row">
          <div className="prose-section prose-row-aside">
            <h2>What I would change</h2>
          </div>
          <div className="prose-section">
            <p>
              The tag vocabulary needs a periodic merge pass and the app does not prompt for one,
              so two family-only tags from an early version are still live and still matching
              everything. Merging is a drag now. The reminder to do it still isn&rsquo;t there.
            </p>
            <p>
              <a className="prose-link" href="/features">
                The full list of what it does &rarr;
              </a>
            </p>
          </div>
        </section>

        <section className="prose-cta">
          <h2>Try it with real saves in it</h2>
          <p>
            The actual app, filled with a copy of my library. No account, nothing to sign up for.
            Search it, filter it, open any site to see its captures, palette and typefaces, and
            watch a save happen.
          </p>
          <a className="prose-cta-link" href="/demo">
            Open the demo
          </a>
        </section>
      </main>
    </>
  );
}
