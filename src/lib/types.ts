// Core domain types. See PRODUCT_PLAN.md §5 (song model) and §6 (slide types).

export type SectionType =
  | "verse"
  | "chorus"
  | "pre-chorus"
  | "bridge"
  | "intro"
  | "interlude"
  | "outro"
  | "tag"
  | "refrain"
  | "other";

export type LicenseStatus = "public-domain" | "user-owned" | "licensed";

export interface Section {
  /** Stable id within the song, e.g. "v1", "c". */
  id: string;
  type: SectionType;
  /** Display label, e.g. "Verse 1". Derived from type if omitted. */
  label?: string;
  /** Lyrics text. A blank line starts a new slide. */
  lyrics: string;
}

export interface Song {
  id: string;
  title: string;
  author?: string;
  year?: number;
  /** Copyright line, e.g. "© 2001 Thankyou Music". Shown on the song's first slide. */
  copyright?: string;
  /** CCLI song number, for licence reporting. Shown on the song's first slide. */
  ccliNumber?: string;
  licenseStatus: LicenseStatus;
  language: string;
  tags: string[];
  updatedAt?: string;
  /** When the song was added to this library (ISO date). Songs from before this was kept have none. */
  addedAt?: string;
  sections: Section[];
  /**
   * Order the sections are sung, as section ids. A section id may repeat.
   * Empty = use the default sequence (see defaultSequence in songText.ts).
   */
  arrangement: string[];
  /** Theme for this song wherever it is used (unless a playlist item overrides it). */
  themeId?: string;
  /** Instrumental music that plays with the words, for songs from a music package. */
  music?: SongMusic;
}

/** One audio file of a song's music, and the slide changes that happen during it. */
export interface MusicPiece {
  mediaId: string;
  /** Seconds until the next piece starts. The file is longer, so notes ring over the join. */
  length: number;
  /** Which slide of the section to show, and when. Negative = before this piece starts. */
  cues: { page: number; at: number }[];
  /** When each word of a slide is sung: `word` counts from 0 on its page. Older packages have none. */
  words?: { page: number; word: number; at: number; end: number }[];
  /** On a section's `body`: the beats counted before the singing starts (negative, first to last). */
  count?: number[];
}

export interface SongMusic {
  version: 1;
  intro: MusicPiece;
  /**
   * By section id. A section is its `body`, then its last line: `close` leads on to the next
   * section, `final` slows down and ends. So any section can be the last one sung.
   */
  sections: Record<string, { body: MusicPiece; close: MusicPiece; final: MusicPiece }>;
  credits: string;
}

export type SlideKind =
  | "song"
  | "text"
  | "scripture"
  | "image"
  | "video"
  | "countdown"
  | "announcements"
  | "servicestart"
  | "spotlight"
  | "offering"
  | "contact"
  | "communion"
  | "baptism"
  | "blank";
export type ImageFit = "contain" | "cover";

/** Where text sits on a text slide, and the picture that goes with it. */
export interface TextLayout {
  align: "left" | "center" | "right";
  valign: "top" | "middle" | "bottom";
  /** Multiplier on the largest text size that fits, 0.5–1.5. */
  scale: number;
  /** Optional picture in the media store. */
  imageId?: string;
  imageName?: string;
  /** "background" puts the picture behind the text, darkened by `imageDim`. */
  imagePosition: "left" | "right" | "top" | "background";
  imageFit: ImageFit;
  /** 0–0.9, only for a background picture. */
  imageDim: number;
  /** Dark rounded panel behind the text, for busy backgrounds. */
  panel: boolean;
}

export const DEFAULT_TEXT_LAYOUT: TextLayout = {
  align: "center",
  valign: "middle",
  scale: 1,
  imagePosition: "right",
  imageFit: "cover",
  imageDim: 0.5,
  panel: false,
};

// ---------------------------------------------------------------------------
// Canvas slides: free-form boxes placed anywhere on the slide (see lib/canvas.ts).
// Positions and sizes are percentages of the slide (x, w of its width; y, h of its height),
// and font sizes are percentages of the slide height, so they look the same at any resolution.
// ---------------------------------------------------------------------------

interface CanvasBase {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 0–1, default 1. */
  opacity?: number;
}

export interface CanvasText extends CanvasBase {
  type: "text";
  /** Formatted text (see richText.ts): paragraphs, "- " bullets, "# " headings, **bold**, *italic*. */
  text: string;
  /** Font size as % of the slide height. */
  size: number;
  /** Undefined = the theme's font / colour / shadow. */
  font?: FontKey;
  color?: string;
  shadow?: boolean;
  align: "left" | "center" | "right";
  valign: "top" | "middle" | "bottom";
  bold: boolean;
  italic: boolean;
  /** Box colour behind the text, if any. */
  fill?: string;
  fillOpacity?: number;
  /** Corner rounding, % of the slide height. */
  radius?: number;
}

export interface CanvasImage extends CanvasBase {
  type: "image";
  /** Empty = a placeholder waiting for a picture (not shown on the projector). */
  mediaId: string;
  name?: string;
  fit: ImageFit;
  radius: number;
}

export interface CanvasShape extends CanvasBase {
  type: "shape";
  shape: "rect" | "ellipse";
  fill: string;
  radius: number;
}

export interface CanvasIcon extends CanvasBase {
  type: "icon";
  icon: AnnouncementIcon;
  color: string;
  /** Circle behind the icon, if any. */
  circle?: string;
}

export type CanvasElement = CanvasText | CanvasImage | CanvasShape | CanvasIcon;

/** Icons offered for announcements (names of lucide icons, see components/announcementIcons.ts). */
export type AnnouncementIcon =
  | "megaphone"
  | "calendar"
  | "clock"
  | "map-pin"
  | "users"
  | "baby"
  | "coffee"
  | "utensils"
  | "music"
  | "book-open"
  | "heart"
  | "hand-heart"
  | "church"
  | "gift"
  | "cake"
  | "star"
  | "bell"
  | "info"
  | "mic"
  | "bus"
  | "party-popper"
  | "sprout"
  | "globe"
  | "hand-coins"
  | "praying-hands"
  | "cross"
  | "book-heart"
  | "scroll"
  | "flame"
  | "droplets"
  | "wine"
  | "hand-helping"
  | "heart-handshake"
  | "house-heart"
  | "mars"
  | "venus"
  | "user"
  | "backpack"
  | "graduation-cap"
  | "school"
  | "guitar"
  | "piano"
  | "camera"
  | "tent"
  | "trophy"
  | "volleyball"
  | "plane"
  | "car"
  | "soup"
  | "chef-hat"
  | "stethoscope"
  | "piggy-bank"
  | "ticket"
  | "phone"
  | "mail"
  | "lightbulb"
  | "sun"
  | "wheat"
  | "leaf"
  | "sparkles"
  | "ribbon"
  | "calendar-heart";

export interface AnnouncementEntry {
  id: string;
  icon: AnnouncementIcon;
  title: string;
  /** e.g. "Sunday 7 December, 6 pm" */
  when?: string;
  /** e.g. "Church hall" */
  where?: string;
  details?: string;
  imageId?: string;
  imageName?: string;
}

export interface CountdownConfig {
  /**
   * "duration": count down from when the slide is shown. "until": count down to a clock time today.
   * "manual" (service start only): no clock; the end text comes on the next slide, when you press Next.
   */
  mode: "duration" | "until" | "manual";
  /** For "duration". */
  seconds: number;
  /** For "until", 24h "HH:MM". */
  until: string;
  /** Shown when the countdown reaches zero (empty = show 0:00). */
  endText?: string;
  /** Go to the next slide when it reaches zero, while presenting. Undefined = yes. */
  advance?: boolean;
}

/** A slide ready to render. Produced from songs and other playlist items. */
export interface ResolvedSlide {
  /** Unique within a playlist run, e.g. "item-3:2". Starts with the playlist item id. */
  key: string;
  kind: SlideKind;
  /** Small caption shown to the operator, e.g. "Verse 1". */
  label: string;
  /** Heading above the lines (text and countdown slides). */
  title?: string;
  lines: string[];
  /** The words can be coloured as they are sung (song slides whose music has word times). */
  timed?: true;
  /** Small text at the bottom of the slide (song credits, scripture reference, caption). */
  footer?: string;
  /** Image or video in the media store. */
  mediaRef?: string;
  fit?: ImageFit;
  loop?: boolean;
  muted?: boolean;
  countdown?: CountdownConfig;
  /** Text slides and scripture: formatted text (see richText.ts) and where it goes. */
  rich?: { body: string; layout: TextLayout };
  /** Canvas slides: the boxes to draw. */
  canvas?: CanvasElement[];
  /** Canvas slides: a colour used instead of the theme's background. */
  canvasBackground?: string;
  /** Announcement slides: one or more entries, and the accent colour for their icons. */
  announcements?: { heading?: string; entries: AnnouncementEntry[]; accent: string; single: boolean; columns?: number };
  /** Scripture and offering slides: the picture beside or behind the words. */
  picture?: SlidePicture;
  /** Offering slides. */
  offering?: OfferingContent;
  /** Contact slides. */
  contact?: ContactContent;
  /** Service start slides: the groups to go round, and how long each is shown (the countdown is in `countdown`). */
  carousel?: { groups: AnnouncementGroup[]; seconds: number; accent: string };
  /** Spotlight slides: the blocks to go round and how long each is shown. */
  spotlight?: { blocks: SpotlightBlock[]; seconds: number; accent: string; imageSide: "left" | "right" };
  /** Editor previews: show this group/block (by id) and hold it, instead of going round. */
  focus?: string;
  /** Service start with no countdown: the slide after it that shows the end text. */
  finale?: boolean;
  /** Theme chosen for this slide (item → song → playlist → church default). */
  themeId?: string;
}

interface ItemBase {
  id: string;
  /** Theme override for this item only. */
  themeId?: string;
  /** Kept in the playlist but left out of the presentation. */
  hidden?: boolean;
  /** The slides-library entry this slide was saved to or taken from (see appStore.ts). */
  libraryId?: string;
  /**
   * A name chosen for this item in the service order (and the printed service plan), instead of the
   * one made from its contents. Not used for songs, which go by their title.
   */
  orderName?: string;
}

/** An optional picture on a scripture or offering slide. */
export interface SlidePicture {
  /** Picture in the media store. */
  mediaId: string;
  name?: string;
  /** "background" puts the picture behind the text, darkened by `dim`. */
  position: "left" | "right" | "top" | "background";
  fit: ImageFit;
  /** 0–0.9, only for a background picture. */
  dim: number;
}

export const DEFAULT_SLIDE_PICTURE: Omit<SlidePicture, "mediaId"> = { position: "background", fit: "cover", dim: 0.5 };

export interface SongItem extends ItemBase {
  kind: "song";
  songId: string;
  /** Optional per-playlist override of the song's arrangement. */
  arrangement?: string[];
  /** How fast to play the song's music (1 = as recorded). */
  musicSpeed?: number;
}

export interface TextSlideItem extends ItemBase {
  kind: "text";
  title?: string;
  /**
   * Formatted text: a blank line starts a paragraph, "- " a bullet, "# " a heading,
   * **bold**, *italic*, and a line with only "---" starts a new slide.
   */
  body: string;
  /** Missing on slides made before layouts existed (= DEFAULT_TEXT_LAYOUT). */
  layout?: TextLayout;
  /**
   * Free-form slide made in the canvas editor. When present it replaces title/body/layout on
   * screen (body then only holds the plain text, for searching and naming).
   */
  canvas?: {
    elements: CanvasElement[];
    /** Solid colour behind the boxes, instead of the theme's background. */
    background?: string;
  };
}

export interface AnnouncementsItem extends ItemBase {
  kind: "announcements";
  /** Heading over the list, e.g. "This week". */
  heading: string;
  entries: AnnouncementEntry[];
  /** "together": several per slide as cards. "single": one big slide each. */
  layout: "together" | "single";
  /** Columns of cards when shown together: 1 is a list, undefined or 0 = chosen to fit. */
  columns?: number;
  /** Notices on each slide when shown together (undefined = ANNOUNCEMENTS_PER_SLIDE). */
  perSlide?: number;
  /** Colour of the icon circles. */
  accent: string;
}

/** What an offering slide shows. */
export interface OfferingContent {
  /** e.g. "Offering" */
  title: string;
  /** Encouragement or a Bible verse, e.g. "God loves a cheerful giver." */
  message: string;
  /** Where the verse is from, e.g. "2 Corinthians 9:7". */
  reference?: string;
  /** Other ways to give, e.g. bank details or "Baskets at the doors". */
  details?: string;
  /** "link": a QR code made from `link`. "image": a QR code picture (e.g. from the bank). */
  qr: "none" | "link" | "image";
  link?: string;
  qrImageId?: string;
  qrImageName?: string;
  /** Under the QR code, e.g. "Scan to give online". */
  qrLabel?: string;
  accent: string;
  /** Optional picture next to or behind the text. */
  picture?: SlidePicture;
}

export interface OfferingItem extends ItemBase, OfferingContent {
  kind: "offering";
}

/** Ways to reach the church, in the order the slide shows them. */
export const CONTACT_CHANNELS = ["website", "email", "phone", "whatsapp", "address", "instagram", "facebook", "youtube", "tiktok"] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];

/** What a contact slide shows. */
export interface ContactContent {
  /** e.g. "Stay connected" */
  title: string;
  message?: string;
  /** Empty channels are left off the slide. */
  channels: Partial<Record<ContactChannel, string>>;
  /** Show the church logo (or name, if there is no logo). */
  showLogo: boolean;
  /** Also show a QR code for the website. */
  websiteQr: boolean;
  accent: string;
}

export interface ContactItem extends ItemBase, ContactContent {
  kind: "contact";
}

/** A group of notices on the service start slide, e.g. "Men's ministry" or "Prayer". */
export interface AnnouncementGroup {
  id: string;
  name: string;
  icon: AnnouncementIcon;
  entries: AnnouncementEntry[];
}

/**
 * Shown before the service: a countdown, and the announcement groups one after another
 * (each for `seconds`), going round until the countdown finishes.
 */
export interface ServiceStartItem extends ItemBase {
  kind: "servicestart";
  /** e.g. "Service starts in" */
  title: string;
  countdown: CountdownConfig;
  groups: AnnouncementGroup[];
  /** How long each group stays on screen. */
  seconds: number;
  accent: string;
}

/** One block of a spotlight slide: a title, some text and, if wanted, a picture. */
export interface SpotlightBlock {
  id: string;
  title: string;
  text: string;
  imageId?: string;
  imageName?: string;
}

/**
 * Text-and-picture blocks that take turns on one slide (each for `seconds`), the next one
 * sliding in as the last slides out.
 */
export interface SpotlightItem extends ItemBase {
  kind: "spotlight";
  /** Small heading shown in the corner, e.g. "Coming up". */
  title: string;
  blocks: SpotlightBlock[];
  seconds: number;
  accent: string;
  /** Which side the picture sits on. */
  imageSide: "left" | "right";
}

/**
 * Communion (the Lord's Supper) and baptism slides: a heading, a verse and a picture, picked from
 * ready-made ones (see lib/ordinances.ts) or the church's own.
 */
export interface OrdinanceItem extends ItemBase {
  kind: "communion" | "baptism";
  /** e.g. "The Lord's Supper" */
  title: string;
  /** e.g. "1 Corinthians 11:26" */
  reference: string;
  /** e.g. "WEB" */
  version?: string;
  text: string;
  picture?: SlidePicture;
}

export interface ScriptureItem extends ItemBase {
  kind: "scripture";
  /** e.g. "John 3:16-17" */
  reference: string;
  /** Optional heading shown above the verses, e.g. "The Lord is my shepherd". */
  title?: string;
  /** e.g. "KJV" */
  version?: string;
  /** Verse text; a blank line starts a new slide. */
  text: string;
  /** Optional picture next to or behind the verses. */
  picture?: SlidePicture;
}

export interface ImageItem extends ItemBase {
  kind: "image";
  mediaId: string;
  name?: string;
  fit: ImageFit;
  caption?: string;
}

export interface VideoItem extends ItemBase {
  kind: "video";
  mediaId: string;
  name?: string;
  fit: ImageFit;
  loop: boolean;
  muted: boolean;
}

export interface CountdownItem extends ItemBase {
  kind: "countdown";
  title?: string;
  countdown: CountdownConfig;
}

export interface BlankSlideItem extends ItemBase {
  kind: "blank";
}

/** A heading in the service order (e.g. "Sermon"). Makes no slides. */
export interface SectionItem extends ItemBase {
  kind: "section";
  title: string;
}

/** An empty slot from a service template, filled in each week. Makes no slides until filled. */
export interface PlaceholderItem extends ItemBase {
  kind: "placeholder";
  label: string;
  accepts: "song" | "scripture" | "slide";
}

export type PlaylistItem =
  | SongItem
  | TextSlideItem
  | ScriptureItem
  | ImageItem
  | VideoItem
  | CountdownItem
  | AnnouncementsItem
  | ServiceStartItem
  | SpotlightItem
  | OfferingItem
  | ContactItem
  | OrdinanceItem
  | BlankSlideItem
  | SectionItem
  | PlaceholderItem;

/** A playlist item without its id (copied into playlists from templates and the slide library). */
export type ItemData = PlaylistItem extends infer T ? (T extends PlaylistItem ? Omit<T, "id"> : never) : never;

/** A slide kept in the slides library, to reuse in any playlist. */
export interface LibrarySlide {
  id: string;
  name: string;
  item: ItemData;
  updatedAt: string;
}

/** The usual order of a service, to start new playlists from. */
export interface ServiceTemplate {
  id: string;
  name: string;
  items: ItemData[];
}

/** A song shown while presenting on a given day. */
export interface SongUse {
  songId: string;
  /** Local date, "YYYY-MM-DD". */
  date: string;
  playlist?: string;
}

/** A named list of songs (e.g. "Christmas", "Communion"). */
export interface SongList {
  id: string;
  name: string;
  songIds: string[];
}

export interface Playlist {
  id: string;
  name: string;
  items: PlaylistItem[];
  /** Theme for the whole playlist (items and songs can override it). */
  themeId?: string;
}

// ---------------------------------------------------------------------------
// Look and feel (PRODUCT_PLAN.md §6 Themes)
// ---------------------------------------------------------------------------

export type BackgroundType = "solid" | "gradient" | "image" | "video";
export type FontKey = "sans" | "serif" | "rounded" | "condensed";
export type LogoPosition = "top-left" | "top-right" | "bottom-left" | "bottom-right";

export interface Theme {
  id: string;
  name: string;
  /** Built-in themes can't be edited or deleted; duplicate them instead. */
  builtIn?: boolean;
  background: {
    type: BackgroundType;
    color: string;
    /** Second colour for gradients. */
    color2: string;
    /** Gradient angle in degrees. */
    angle: number;
    /** Image or video in the media store. */
    mediaId?: string;
    mediaName?: string;
    /** Darkening layer over images/videos so text stays readable, 0–0.9. */
    overlay: number;
  };
  text: {
    font: FontKey;
    color: string;
    shadow: boolean;
    align: "left" | "center";
    uppercase: boolean;
    /** Multiplier on the maximum text size, 0.6–1.4. */
    scale: number;
    /** Colour of words as they are sung (#rrggbb). Without it, one that suits the theme is chosen. */
    highlight?: string;
  };
  /** Show the church logo on slides with this theme. */
  showLogo: boolean;
}

export interface ChurchProfile {
  name: string;
  logoMediaId?: string;
  logoName?: string;
  logoPosition: LogoPosition;
  /** Logo height as % of the slide height, 4–30. */
  logoSize: number;
  /** 0.1–1 */
  logoOpacity: number;
  /** The church's CCLI licence number, added to song credits. */
  ccliLicence?: string;
  defaultThemeId: string;
}

/** What the renderer needs to draw the church logo. */
export interface LogoSettings {
  mediaId?: string;
  position: LogoPosition;
  size: number;
  opacity: number;
  churchName: string;
}
