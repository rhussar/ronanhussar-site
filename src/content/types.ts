/**
 * Content model. `site.ts` is the file Ronan edits; everything else derives
 * from it through `src/lib/content.ts`.
 */

export type ChannelId =
  | "youtube"
  | "substack"
  | "x"
  | "instagram"
  | "linkedin"
  | "github"
  | "calendar"
  | "leland";

export interface Channel {
  id: ChannelId;
  /** Display name, e.g. "YouTube". */
  label: string;
  /** Public https URL. The client may upgrade it to an app link. */
  url: string;
  /** Handle shown on the leaflet, e.g. "@ronanhussar". */
  handle: string;
  /** The call to action on the wall label, e.g. "Subscribe". */
  cta: string;
  /** The primary channel gets the biggest leaflet and the Subscribe link. */
  primary?: boolean;
  /** The one-line description under the handle, as the channel page shows it. */
  blurb?: string;
}

/** Rooms match `src/world/layout.ts`. */
export type RoomId =
  | "living"
  | "courtyard"
  | "portico"
  | "reading"
  | "athletics"
  | "screening"
  | "workshop"
  | "deck"
  | "outside";

export type WorkKind =
  | "photo" // a framed photograph on a slot
  | "project" // a project plinth in the workshop
  | "plate" // a results plate (races, PRs)
  | "text"; // a freestanding text panel

export interface Work {
  /** URL slug: /w/[id]. Lowercase, hyphens. */
  id: string;
  title: string;
  kind: WorkKind;
  room: RoomId;
  /** A slot id from `layout.ts`. Content integrity tests enforce this. */
  slot: string;
  /** Museum label "date" line, free text ("2024", "Oct 2023"). */
  date?: string;
  /** Museum label "medium" line ("Marathon · 42.2 km", "Chrome extension"). */
  medium?: string;
  /** The wall label body. One or two short paragraphs. */
  label: string;
  /** Key into photos.generated.json. Required for `photo` works. */
  photo?: string;
  /** Alt text for the photo, for the HTML pages and the label dialog. */
  alt?: string;
  /** External link (project site, race result, repo). */
  href?: string;
  /**
   * False when `href` refuses to be framed (X-Frame-Options / frame-ancestors):
   * the workshop computer then shows the label and a link instead of an iframe.
   */
  embed?: boolean;
  /**
   * A snapshot of `href` under `public/previews/`, shown in the computer's
   * window when the site cannot be framed. Made with `npm run previews`.
   */
  preview?: string;
  /** Hero pieces get the 2048 px texture on the high tier. */
  hero?: boolean;
  /** False leaves the wall beside the piece bare; the label dialog still opens on tap. */
  plaque?: boolean;
  /** Optional keywords shown in the catalogue. */
  tags?: string[];
}

export interface Discovery {
  id: string;
  room: RoomId;
  /** Shown once found. */
  title: string;
  /** The label that appears when found. */
  label: string;
  /** The hint shown after 3 finds or 2 minutes. */
  hint: string;
  /** Prop id from `layout.ts`. */
  prop: string;
}

/** One book from Ronan's reading list, shelved in the reading room. */
export interface Book {
  /** Lowercase, hyphens. Used as the pick target `book:<id>`. */
  id: string;
  title: string;
  author?: string;
  /** Year first published. */
  year?: number;
  /** "Fiction Novel", "Philosophy", "Memoir"… free text. */
  category?: string;
  /** When it was finished, free text ("October 2020"). Listed in this order. */
  finished: string;
  pages?: number;
  /** Where it was read ("Chicago", "Lefkada"). */
  where?: string;
  /** Ronan's own note. One or two short paragraphs; may be missing. */
  note?: string;
}

/**
 * The open book on the stone stand in the portico: a few words about Ronan
 * across two pages, signed at the foot of the second.
 */
export interface AboutBook {
  /** Heading at the top of the left page. */
  title: string;
  /** The left and right pages, each a list of paragraphs. */
  pages: [string[], string[]];
  /** Signed in a hand at the foot of the right page. */
  signature: string;
  /** A line under the signature: where and when. */
  signed?: string;
}

export interface Profile {
  name: string;
  /** One line under the name on the title wall. */
  tagline: string;
  /** Intro paragraphs on the title wall. */
  intro: string[];
  /** What people should remember. Used for the JSON-LD Person description. */
  remember: string;
  /** A surprising fact, shown on the back of the title wall. */
  surprising?: string;
  /** Shown on the front desk if present. */
  email?: string;
  location?: string;
}

export interface Site {
  profile: Profile;
  channels: Channel[];
  works: Work[];
  discoveries: Discovery[];
  /** The reading-room shelf, oldest read first. */
  books: Book[];
  about: AboutBook;
  /**
   * YouTube channel id (UC…) and Substack host used for the feeds. Both may
   * be empty until M2, in which case the snapshot is used.
   */
  feeds: {
    youtubeChannelId: string;
    substackHost: string;
  };
}

/** One item from a feed (video or essay). */
export interface FeedItem {
  id: string;
  title: string;
  url: string;
  /** ISO date. */
  published: string;
  /** Same-origin thumbnail route, e.g. /media/yt/abc. */
  thumbnail?: string;
  /** For YouTube: true for Shorts (title or URL says so). */
  isShort?: boolean;
  /** For Substack: a one-line teaser. */
  summary?: string;
  /** For YouTube: the first paragraph of the description. */
  description?: string;
}

export interface Feeds {
  videos: FeedItem[];
  essays: FeedItem[];
  /** ISO time of the fetch that produced this. */
  fetchedAt: string;
}

export interface PhotoManifestEntry {
  /** Content hash, used in file names. */
  hash: string;
  width: number;
  height: number;
  /** Dominant colour as #rrggbb, for placeholders and frame mats. */
  color: string;
  /** Tiny inline placeholder (data URL). */
  placeholder: string;
  /** Available sizes for the HTML `<picture>`. */
  sizes: number[];
  /** Available KTX2 sizes for the walls. */
  ktx2: number[];
  /** Link-preview JPEG path. */
  preview: string;
}

export type PhotoManifest = Record<string, PhotoManifestEntry>;
