import type { Site, Work } from "./types";

/** [slot, id, photo key, title, date, medium, label, alt, hero?] */
type GalleryPiece = [string, string, string, string, string, string, string, string, boolean?];

/** The living-room photos: standing frames on the consoles, unlabelled, the label opening on tap. */
function gallery(pieces: GalleryPiece[]): Work[] {
  return pieces.map(([slot, id, photo, title, date, medium, label, alt, hero]) => ({
    id, title, kind: "photo", room: "living", slot, date, medium: `Photograph · ${medium}`, label, photo, alt, hero, plaque: false, tags: ["gallery"],
  }));
}

/**
 * ← This is the file Ronan edits.
 *
 * Everything on the site (the entrance page, /w/[id], /catalogue, the sitemap,
 * the link-preview images, the wall labels in the world) is derived from
 * this object by `src/lib/content.ts`.
 *
 * Rules: `slot` and `prop` ids must exist in `src/world/layout.ts`; `photo`
 * keys must exist in `photos.generated.json` (run `npm run photos`).
 * `npm test` checks all of that.
 *
 * TODO(ronan) markers are the things PLAN.md asks for by M2 and M4.
 */
export const site: Site = {
  profile: {
    name: "Ronan Hussar",
    tagline: "Builder, runner, occasional windsurfer.",
    // The first line is the lede on the second screen and the heading of the
    // hall's title wall; the rest follow it as paragraphs in both places.
    intro: [
      "I built this villa to share my life",
      "You can find projects, videos, and moments that represent my growth and curiosity.",
    ],
    remember:
      "Ronan Hussar builds software (Rontext, Quick Add Calendar, MacroFlow), runs marathons and triathlons, lifts, and windsurfs.",
    // TODO(ronan): a surprising fact, shown on the back of the open front door.
    surprising: undefined,
    // TODO(ronan): an email to show, if any.
    email: undefined,
    location: undefined,
  },

  // TODO(ronan): confirm the five social URLs. GitHub is confirmed.
  channels: [
    {
      id: "youtube",
      label: "YouTube",
      url: "https://www.youtube.com/@ronanhussar",
      handle: "@ronanhussar",
      cta: "Subscribe",
      primary: true,
      blurb: "Tech, Startups, & Lifestyle",
    },
    {
      id: "substack",
      label: "Substack",
      url: "https://ronanhussar.substack.com",
      handle: "ronanhussar.substack.com",
      cta: "Read the essays",
    },
    {
      id: "x",
      label: "X",
      url: "https://x.com/ronanhussar",
      handle: "@ronanhussar",
      cta: "Follow",
    },
    {
      id: "instagram",
      label: "Instagram",
      url: "https://www.instagram.com/ronanhussar",
      handle: "@ronanhussar",
      cta: "Follow",
    },
    {
      id: "linkedin",
      label: "LinkedIn",
      url: "https://www.linkedin.com/in/ronanhussar",
      handle: "in/ronanhussar",
      cta: "Connect",
    },
    {
      id: "github",
      label: "GitHub",
      url: "https://github.com/rhussar",
      handle: "rhussar",
      cta: "See the code",
    },
    {
      id: "calendar",
      label: "Calendar",
      url: "https://calendar.app.google/DMcEnWkWyeB7huKNA",
      handle: "Book a time with Ronan",
      cta: "Book a call",
    },
    {
      // The banner in the reading room. Leland won't frame (frame-ancestors
      // 'self'), so tapping it opens a card with a button out.
      id: "leland",
      label: "Leland",
      url: "https://www.joinleland.com/ronan-hussar?referralCode=ronan-hussar&referralType=1",
      handle: "1:1 coaching with Ronan",
      cta: "Book coaching",
      blurb: "Yale MBA Silver Scholar. Coaching non-target undergrads.",
    },
  ],

  works: [
    // ── Workshop: projects, as apps on the computer ────────────────────
    // `href` is what the computer shows in its window. A site that refuses
    // framing (X-Frame-Options: DENY) gets `embed: false` and the window
    // shows the label with a link out instead.
    {
      id: "rontext",
      title: "Rontext",
      kind: "project",
      room: "workshop",
      slot: "workshop-app-1",
      date: "2025–",
      medium: "Next.js · Postgres · MCP server · Chrome extension · Mac agent",
      label:
        "A personal CRM for the people you actually know. One record per person, layered with what LinkedIn, Gmail, Messages and Calendar quietly know about them, turned into a feed of who to talk to next. Every byte stays in a database you own.",
      href: "https://rontext-demo.vercel.app/",
      tags: ["software", "crm", "mcp"],
    },
    {
      id: "quick-add-calendar",
      title: "Quick Add Calendar",
      kind: "project",
      room: "workshop",
      slot: "workshop-app-2",
      date: "2025",
      medium: "Chrome extension · Google Calendar",
      label:
        "Click it, paste text or attach a PDF or screenshot, and the event lands on your Google Calendar. The extension pulls out the name, time, place and details; you review before anything is saved.",
      href: "https://www.quickaddcal.com/install",
      // quickaddcal.com sends X-Frame-Options: DENY, so the window shows a
      // snapshot instead; drop that header there to get the live site.
      embed: false,
      preview: "/previews/quick-add-calendar.webp",
      tags: ["software", "extension"],
    },
    {
      id: "macroflow",
      title: "MacroFlow",
      kind: "project",
      room: "workshop",
      slot: "workshop-app-3",
      date: "2024",
      medium: "Excel add-in · VBA · AI",
      label:
        "An Excel add-in for building and running your own macros without writing code. Describe what a macro should do in plain English and MacroFlow writes the VBA; every macro gets a name, an icon and a keyboard shortcut, and nothing leaves your machine.",
      href: "https://www.macroflow.ai",
      tags: ["software", "excel"],
    },

    // ── Athletics: windsurfing, on the courtyard wall between the boards ──
    {
      id: "windsurfing-vassiliki",
      title: "Planing off Vassiliki",
      kind: "photo",
      room: "athletics",
      slot: "athletics-windsurf-1",
      date: "July 2026",
      medium: "Photograph · Club Vass, Lefkada",
      label:
        "Hooked in and flat out across the bay at Vassiliki, the afternoon thermal filling in over the hills behind. Photo by PROtography.",
      photo: "windsurf-lefkada-1",
      alt: "Ronan windsurfing at speed on a red board with a red and clear sail, grinning, with a green hillside behind him.",
      hero: true,
      plaque: false,
      tags: ["windsurfing", "lefkada"],
    },
    {
      id: "windsurfing-vassiliki-2",
      title: "Upwind through the fleet",
      kind: "photo",
      room: "athletics",
      slot: "athletics-windsurf-2",
      date: "July 2026",
      medium: "Photograph · Club Vass, Lefkada",
      label:
        "The next evening, railing upwind past the beach with the rest of the fleet out. Photo by PROtography.",
      photo: "windsurf-lefkada-2",
      alt: "Ronan leaning back in the harness on a red windsurfer, sailing towards the camera with the beach and villas of Vassiliki behind.",
      hero: true,
      plaque: false,
      tags: ["windsurfing", "lefkada"],
    },

    // ── Living room: photos standing on the consoles ──────────────────
    // South wall: Big Sur and Lefkada. North wall: Syracuse, Whitman and
    // Orange Tank. Then the two consoles in the arcade.
    ...gallery([
      ["living-side-sw-1", "big-sur-bixby", "gallery-big-sur-bixby", "Bixby Creek Bridge", "April 2026", "Big Sur International Marathon",
        "Halfway up the coast on Highway 1, crossing the bridge with the cliffs and the Pacific behind.",
        "Ronan running across a concrete arch bridge on a coastal highway, cliffs and scrub behind him and other runners strung out along the road."],
      ["living-side-sw-2", "big-sur-stride", "gallery-big-sur-stride", "Holding pace", "April 2026", "Big Sur International Marathon",
        "Watch checked, cap on backwards, somewhere along the coast road.",
        "Close-up of Ronan mid-stride in a black T-shirt and backwards cap, race bib A2129 pinned on, a blurred runner behind."],
      ["living-side-sw-3", "big-sur-finish", "gallery-big-sur-finish", "26.2", "April 2026", "Big Sur International Marathon",
        "Just past the line in Carmel, medal on.",
        "Ronan after the finish in a black cap and T-shirt with the finisher's medal around his neck and bib A2129 reading Ronan, 26.2."],
      ["living-side-se-1", "big-sur-coast", "gallery-big-sur-coast", "The coast road", "April 2026", "Big Sur International Marathon",
        "A lagoon, a beach and a long way still to go.",
        "Ronan running along a two-lane coastal road beside a lagoon and beach, two other runners behind him."],
      ["living-side-se-3", "lefkada-lean", "gallery-lefkada-lean", "Leaning in", "July 2026", "Club Vass, Lefkada",
        "Hanging off the boom on a gusty afternoon. Photo by PROtography.",
        "Ronan leaning far back off a red windsurfer, spray behind the board, green hills and moored boats in the background."],
      ["living-side-nw-2", "diploma", "gallery-diploma", "Across the stage", "May 2026", "Syracuse University",
        "A handshake, a cord or two, and done.",
        "Ronan in a navy gown and mortarboard with gold stoles, smiling and shaking hands on stage with a faculty member in a top hat and doctoral robes."],
      ["living-side-nw-3", "crouse", "gallery-crouse", "Crouse College", "May 2026", "Syracuse University",
        "On the hill below Crouse, the cherry trees out.",
        "Ronan and a friend in navy gowns with orange stoles on a steep green lawn below a red sandstone clock tower and a pink blossoming tree."],
      ["living-side-nw-1", "graduates", "gallery-graduates", "The class", "May 2026", "Syracuse University",
        "Gowns, stoles and the friends who made it.",
        "A group of about a dozen graduates in navy gowns and stoles standing together on the stadium floor."],
      ["living-side-ne-2", "whitman-orange", "gallery-whitman-orange", "Orange", "March 2026", "Whitman School of Management",
        "Against the one wall at Whitman that could only be Syracuse.",
        "Ronan in a dark suit and white shirt, hands clasped, standing in front of a bright orange wall."],
      ["living-side-se-2", "big-sur-crowd", "gallery-big-sur-crowd", "The last stretch", "April 2026", "Big Sur International Marathon",
        "Crowds at the barriers and the finish close.",
        "Ronan running toward the camera between crowd barriers lined with spectators, bib A2129 on his black T-shirt."],
      ["living-side-ne-1", "orange-tank", "gallery-orange-tank", "Orange Tank", "October 2025", "Whitman School of Management",
        "Making the case from the podium.",
        "Ronan in a suit gesturing as he speaks at a Syracuse podium, a slide of text on the screen behind him and audience members in the foreground."],
      ["living-side-ne-3", "orange-tank-podium", "gallery-orange-tank-podium", "At the podium", "October 2025", "Whitman School of Management",
        "Orange Tank, a moment before the questions.",
        "Ronan smiling at a wooden podium with the Syracuse S on its front, a blue curtain behind."],
      // The two consoles in the arcade: photos standing in frames.
      ["living-table-south-centre", "cap-and-gown", "table-cap-gown", "Cap and gown", "May 2026", "Syracuse University",
        "The formal one, for the mantelpiece.",
        "Studio portrait of Ronan smiling in a navy cap and gown with gold and green stoles, against a grey backdrop."],
      ["living-table-south-outer", "under-the-flags", "table-flag", "Under the flags", "May 2026", "Syracuse University",
        "Diploma cover in hand, in front of the flags.",
        "Ronan in a navy cap and gown with stoles, holding a diploma cover in front of the American and New York State flags."],
      ["living-table-south-inner", "off-the-stage", "table-diploma-walk", "Off the stage", "May 2026", "Syracuse University",
        "Walking off with the diploma, the Dome still cheering.",
        "Ronan in a navy cap and gown walking toward the camera holding a diploma cover, graduates and the stadium behind him."],
      ["living-table-north-centre", "the-seal", "table-seal", "The seal", "May 2026", "Syracuse University",
        "In front of the university seal, orange as it gets.",
        "Ronan in a navy cap and gown holding a diploma cover in front of a bright orange backdrop printed with the Syracuse University seal."],
      ["living-table-north-outer", "atrium", "table-atrium", "The atrium", "March 2026", "Whitman School of Management",
        "Another from the Whitman scholar shoot.",
        "Full-length portrait of Ronan in a dark suit and white shirt, hands clasped, in a bright atrium with orange chairs behind."],
      ["living-table-north-inner", "out-of-the-water", "table-swim-exit", "Out of the water", "August 2024", "Chicago Triathlon",
        "Wetsuit half off, running up from the swim.",
        "Ronan in a black wetsuit and red swim cap running barefoot out of the swim exit between green cones, spectators along the barrier."],
    ]),
  ],

  discoveries: [
    { id: "medal", room: "athletics", prop: "athletics-medal", title: "A medal on the sill", label: "Finisher's medal. Propped on the window sill, where it catches the last of the light.", hint: "Something small stands on a sill in the athletics room." },
    { id: "chalk", room: "athletics", prop: "athletics-chalk-bowl", title: "Chalk bowl", label: "Magnesium carbonate. Grip, and a small ritual before every heavy set.", hint: "Look in the corner of the athletics room." },
    { id: "bench-note", room: "workshop", prop: "workshop-note", title: "Workbench note", label: "A note left on the bench. Half a to-do list, half a promise.", hint: "Read what's lying on a workshop window sill." },
    { id: "guest-book", room: "workshop", prop: "workshop-guest-book", title: "Guest book", label: "Four entries. The fourth is the best one.", hint: "Visitors sign something on their way through the workshop." },
    { id: "paperback", room: "reading", prop: "reading-paperback", title: "A paperback", label: "Left on the window sill, spine cracked at the good part.", hint: "There is a book on a sill in the reading room." },
    { id: "canister", room: "screening", prop: "screening-canister", title: "Film canister", label: "Empty. The film is on the wall.", hint: "Something small sits below the screen." },
    { id: "glove", room: "portico", prop: "portico-glove", title: "A glove by the door", label: "One glove. Its pair is on a trail somewhere.", hint: "Something was left on a sill beside the front door." },
    { id: "signature", room: "outside", prop: "door-signature", title: "A signature", label: "On the back of the front door, where nobody looks first.", hint: "Step around the open front door." },
  ],

  // ── Reading room: the bookshelf ────────────────────────────────────
  // Everything read since 2020, oldest first, with the note written at the
  // time. Tap a spine in the reading room to open it.
  books: [
    { id: "white-tiger", title: "The White Tiger", author: "Aravind Adiga", year: 2008, category: "Fiction", finished: "October 2020", pages: 276, where: "Chicago", note: "Read this in Kanai's class. Don't remember much, but it was an exciting plot." },
    { id: "kite-runner", title: "The Kite Runner", author: "Khaled Hosseini", year: 2003, category: "Fiction", finished: "December 2020", pages: 371, where: "Chicago", note: "Read in Kanai's class. A powerful book that exposed me to the beauty of Afghanistan." },
    { id: "beloved", title: "Beloved", author: "Toni Morrison", year: 1987, category: "Fiction", finished: "April 2021", pages: 322, where: "Chicago", note: "Half read, half used summaries. A powerful book about slavery and culture and freedom and death. Definitely worth a reread at some point." },
    { id: "the-hate-u-give", title: "The Hate U Give", author: "Angie Thomas", year: 2017, category: "Fiction", finished: "October 2021", pages: 444, where: "Chicago", note: "Classic Latin School book, but it wasn't too obnoxious. The movie in class was probably the best part." },
    { id: "american-gods", title: "American Gods", author: "Neil Gaiman", year: 2001, category: "Fantasy", finished: "December 2021", pages: 480, where: "Chicago", note: "Read in Ms. Lemieux's class. A fun book with a fantastical ending. It took you all over the place, with lots of symbolism about American ideals." },
    { id: "death-of-a-salesman", title: "Death of a Salesman", author: "Arthur Miller", year: 1949, category: "Play", finished: "February 2022", pages: 139, where: "Chicago", note: "Wrote one of my earliest (and at the time best) critical analyses of this play. One of the classics." },
    { id: "psychology-of-money", title: "The Psychology of Money", author: "Morgan Housel", year: 2020, category: "Finance", finished: "November 2022", pages: 238, where: "Chicago", note: "Selected to read and present on this book in SOM122. A pretty good read on how psychology plays a role in investing." },
    { id: "stoic-challenge", title: "The Stoic Challenge", author: "William B. Irvine", year: 2019, category: "Philosophy", finished: "February 2023", pages: 192, where: "Arwen", note: "A great introductory book on Stoicism. It focuses on reducing negative emotions in life and learning to view setbacks as challenges to better oneself.\n\nGreat stories, metaphors and examples to show that perspective plays a major role in how one responds to unfortunate challenges. By reducing anger and other negative emotions, one can react better and reduce the consequences. A direct connection to compartmentalisation." },
    { id: "catcher-in-the-rye", title: "The Catcher in the Rye", author: "J. D. Salinger", year: 1951, category: "Fiction", finished: "March 2023", pages: 288, where: "Chicago", note: "A decent coming-of-age story through the eyes of a high-school dropout. He sees the phoniness of the adult world, and that true happiness is merely a facade. After his two-day journey through New York he comes to realise that his mindset was skewing his perception: he was only seeing the negatives of adult life, and true happiness comes from love and family." },
    { id: "invisible-man", title: "Invisible Man", author: "Ralph Ellison", year: 1952, category: "Fiction", finished: "May 2023", pages: 624, where: "Chicago", note: "A very well written book that dives into profound pontification on societal roles and expectations. It balances conformity and individuality while tackling purpose and belonging. Some great scenes, occasionally hard to follow. I found myself disagreeing with the main character often, but his intelligence and confidence were inspiring. I liked the build-up of the idea of invisibility in society. Would definitely recommend." },
    { id: "skeletons-on-the-zahara", title: "Skeletons on the Zahara", author: "Dean King", year: 2004, category: "Historical non-fiction", finished: "June 2023", pages: 384, where: "Chicago", note: "The story of twelve shipwrecked sailors in the barrens of the Sahara and their inspiring fight to return home. Makes me grateful for every sip of water." },
    { id: "the-anomaly", title: "The Anomaly", author: "Hervé Le Tellier", year: 2020, category: "Science fiction", finished: "July 2023", pages: 391, where: "Chicago", note: "Never really clicked for me, but it had a great sci-fi ending." },
    { id: "a-fine-balance", title: "A Fine Balance", author: "Rohinton Mistry", year: 1995, category: "Historical fiction", finished: "August 2023", pages: 624, where: "Chicago", note: "One of my favourite books. Four stories of extremely impoverished people in India in 1975. It captures all the cruelty and corruption, dignity and heroism of India." },
    { id: "running-with-scissors", title: "Running with Scissors", author: "Augusten Burroughs", year: 2002, category: "Memoir", finished: "September 2023", pages: 315, where: "Chicago", note: "A funny, quirky coming-of-age story. I have a good impression of it." },
    { id: "the-secret-history", title: "The Secret History", author: "Donna Tartt", year: 1992, category: "Fiction", finished: "January 2024", pages: 502, where: "Chicago", note: "A murder mystery at a snowy east-coast liberal arts college. Great characters and an even better ending. One of my favourites." },
    { id: "the-perfect-storm", title: "The Perfect Storm", author: "Sebastian Junger", year: 1997, category: "Non-fiction", finished: "March 2024", pages: 299, where: "Chicago", note: "The storylines got a bit jumbled at times, but some parts truly captured the life-or-death situation the sailors and the coast guard faced during the largest storm on the east coast." },
    { id: "billion-dollar-whale", title: "Billion Dollar Whale", author: "Tom Wright & Bradley Hope", year: 2018, category: "Finance", finished: "May 2024", pages: 190, where: "Chicago", note: "Only got halfway as I lost interest. Still, it opened up my perspective on large-scale players: sovereign wealth funds, early-2000s fraud, large infrastructure investments, and the life of Jho Low." },
    { id: "a-thousand-splendid-suns", title: "A Thousand Splendid Suns", author: "Khaled Hosseini", year: 2007, category: "Historical fiction", finished: "June 2024", pages: 432, where: "Chicago", note: "I cried at the end. An extremely sad story with amazing characters. It highlights the perils Afghan women face." },
    { id: "the-sandcastle-girls", title: "The Sandcastle Girls", author: "Chris Bohjalian", year: 2012, category: "Historical fiction", finished: "July 2024", pages: 293, where: "Chicago", note: "A love story set in Turkey during the Armenian genocide, between an American girl there to help and an Armenian man who has lost everything. A powerful story." },
    { id: "house-of-sand-and-fog", title: "House of Sand and Fog", author: "Andre Dubus III", year: 1999, category: "Fiction", finished: "August 2024", pages: 365, where: "Chicago", note: "An exciting book about a family's desire to buy a house in California. Conflicts ensue with realtors, auction bidders and other crazed individuals, and we learn about what this family has gone through, from immigration to minimum-wage jobs. The fog and the house are still memorable." },
    { id: "snow-falling-on-cedars", title: "Snow Falling on Cedars", author: "David Guterson", year: 1994, category: "Fiction", finished: "September 2024", pages: 460, where: "Chicago", note: "A beautiful murder mystery on a small island off Seattle. The scenery is set so well, and it intertwines love with a town grappling with the treatment of Japanese immigrants, many of whom were relocated to internment camps." },
    { id: "everythings-fine", title: "Everything's Fine", author: "Cecilia Rabess", year: 2023, category: "Romance", finished: "October 2024", pages: 326, where: "Syracuse", note: "An investment-banking romance where conflicting political ideologies get in the way. A page-turner, with some awkward moments." },
    { id: "one-hundred-years-of-solitude", title: "One Hundred Years of Solitude", author: "Gabriel García Márquez", year: 1967, category: "Fiction", finished: "December 2024", pages: 383, where: "Chicago", note: "My mom's mom's favourite book, according to Niko. I see why: the fantastical storyline and the central, welcoming maternal figure remind me a lot of both my mom and hers. A beautiful story." },
    { id: "foundations-of-arithmetic", title: "The Foundations of Arithmetic", author: "Gottlob Frege", year: 1884, category: "Philosophy", finished: "February 2025", pages: 119, where: "Syracuse", note: "The first logic book I ever read: a logico-mathematical enquiry into the concept of number. I focused on the core sections my professor deemed worthy, and wrote a paper on it." },
    { id: "hillbilly-elegy", title: "Hillbilly Elegy", author: "J. D. Vance", year: 2016, category: "Memoir", finished: "February 2025", pages: 261, where: "Syracuse", note: "An excellent memoir by the Vice President, written while he was still a lawyer. It unpacks rural America and the issues plaguing the white working class." },
    { id: "the-sense-of-an-ending", title: "The Sense of an Ending", author: "Julian Barnes", year: 2011, category: "Fiction", finished: "February 2025", pages: 164, where: "Chicago and Syracuse", note: "A quick, good read. Well written; I should check out his other work. A good build-up and ending, though I'm not entirely sure of the deeper meaning at the end." },
    { id: "bastard-out-of-carolina", title: "Bastard Out of Carolina", author: "Dorothy Allison", year: 1992, category: "Fiction", finished: "April 2025", pages: 309, where: "Chicago", note: "Puts you in a child's perspective of growing up in South Carolina. But it goes far deeper than that: her family has perils left and right, and her mother is no different. Poor Bone has never known true love, and discovers the worst in humans in her stepfather, Daddy Glen. 10/10, recommend." },
    { id: "a-civil-action", title: "A Civil Action", author: "Jonathan Harr", year: 1995, category: "Legal non-fiction", finished: "June 2025", pages: 492, where: "Chicago", note: "The first legal thriller I ever read. I learned a lot about how a case proceeds, in this instance one that lasted more than ten years. Exciting, but somewhat anticlimactic: the settlement wasn't worth the effort the lead lawyer put in. The acknowledgement of the leukaemia cases outside Boston, from malicious behaviour, was." },
    { id: "siddhartha", title: "Siddhartha", author: "Hermann Hesse", year: 1922, category: "Philosophy", finished: "August 2025", pages: 122, where: "Greece", note: "Started and finished this in Greece. It unpacks the meaning of life, and the ever-changing values and perspectives that humans hold. Highly recommend, but read it when you have time to think.\n\nI read this at a point in my life with lots of moving parts. My mind was on a final-round interview. I wonder where I end up? What would Siddhartha say about this?" },
    { id: "crime-and-punishment", title: "Crime and Punishment", author: "Fyodor Dostoevsky", year: 1866, category: "Fiction", finished: "December 2025", pages: 477, where: "Chicago", note: "Translated by Constance Garnett. My first Dostoevsky; it took over six months to finish, but I'm proud I did and my reading comprehension improved greatly.\n\nIt follows Rodion Raskolnikov, an ambitious yet stifled young man convinced he has the right to murder, and dives into the mind of a corrupted and deeply sorrowful soul. So interesting to see life in Russia in 1866, and how vast and unknown the human condition still is to me." },
    { id: "a-walk-in-the-woods", title: "A Walk in the Woods", author: "Bill Bryson", year: 1998, category: "Travel", finished: "March 2026", pages: 274 },
    { id: "a-confederacy-of-dunces", title: "A Confederacy of Dunces", author: "John Kennedy Toole", year: 1980, category: "Fiction", finished: "June 2026" },
    { id: "mans-search-for-meaning", title: "Man's Search for Meaning", author: "Viktor E. Frankl", year: 1946, category: "Psychology", finished: "July 2026" },
    { id: "make-your-bed", title: "Make Your Bed", author: "William H. McRaven", year: 2017, category: "Self-help", finished: "July 2026", pages: 130, where: "Lefkada", note: "Ten lessons from Navy SEAL training. Many good lessons on perseverance, grit, determination, teamwork and hope. Reads very easily. I'd recommend it to a fourteen-year-old; likely my son or daughter one day." },
  ],

  // The open book on the stone stand in the portico. Keep each page to
  // about 120 words: the type shrinks to fit, but only so far.
  about: {
    title: "Welcome in.",
    pages: [
      [
        "I'm Ronan. I grew up in Chicago, studied finance, accounting, computer science and logic at Syracuse, and I'm now in New Haven at the Yale School of Management.",
        "I think of myself as a builder. I started with small apps, made just to see if I could. Then a macro I wrote as an intern at RSM was picked up across the firm, and I kept wondering why everyone couldn't have one. That question became MacroFlow, my honours thesis and my first company. Rontext and Quick Add Calendar came after, mostly because I wanted them to exist.",
      ],
      [
        "Away from a screen I'm usually moving. I finished the Chicago Triathlon in 95-degree heat and ran the Big Sur Marathon; I've lifted since lockdown turned the garage into a gym; and I windsurf wherever there's wind, most recently off Lefkada.",
        "The rest of me is on the shelves in the reading room. Frege taught me to be precise; the Stoics taught me to keep going when nobody is watching. I would rather be curious than certain, and I'm still finding out who I'll become.",
        "This house is how I keep track. Wander, open what you like, and if something here makes you want to talk, the links are on the table by the door.",
      ],
    ],
    signature: "Ronan Hussar",
    signed: "New Haven, 2026",
  },

  feeds: {
    // The channel id behind @ronanhussar (resolved 2026-09-23) and the Substack host.
    youtubeChannelId: "UCEW5jjv0K1OZUBSSRLlPddA",
    substackHost: "ronanhussar.substack.com",
  },
};
