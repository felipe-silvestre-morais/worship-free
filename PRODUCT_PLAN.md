# WorshipFree — Product Plan

> Working name. A free, simple, offline worship-presentation app for Windows and macOS, inspired by EasySlides.

**Status:** Draft v0.1 · **Last updated:** 2026-11-25

---

## 1. Vision

Small and medium churches often have no budget for presentation software, and no tech team. They need to put song lyrics, a few images and some announcements on a projector, in the right order, and move through them with the keyboard.

**WorshipFree** is a free, open-source desktop app that does exactly that:

- Install it, open it, and add your church's songs (pasted from CCLI SongSelect or typed in).
- Build a service playlist in a couple of minutes.
- Present it on the projector with the keyboard.
- Share a whole service, or a whole song collection, as **one file** that anyone else can double-click to import.

### Principles

1. **Simple first.** Every feature must be usable by a volunteer on Sunday morning with no training.
2. **Offline and local.** No accounts, no cloud, no telemetry. Works with no internet.
3. **Keyboard-first presenting.** The operator should never need the mouse during the service.
4. **Plug and play sharing.** One file contains everything; importing is a double-click.
5. **Legally safe by default.** The bundled song list contains only verified public-domain texts.
6. **Free forever.** Open-source, no paywalled features.

### Non-goals (v1)

- Cloud sync, user accounts, online song marketplace.
- Live-streaming production (NDI, multi-camera). A simple OBS browser-source output is a later idea.
- Replacing full tools like ProPresenter or Planning Center.
- Mobile apps (a phone *remote control* is a later idea).
- Licensed or modern copyrighted songs bundled in the app (users can add their own; see §10).

---

## 2. Target users

| Persona | Needs |
|---|---|
| **Volunteer operator** (main user) | Open the app, load this Sunday's playlist, click through slides. Zero learning curve. |
| **Pastor / worship leader** | Pick songs and build the order of service in advance, add announcements and a welcome slide. |
| **Small church / church plant** | Free software, a ready-made hymn list, the church logo on every slide. |
| **Network of churches** | Share a song collection or a template service with other churches as a single file. |

---

## 3. Scope: requirements mapped to features

| # | Requirement | Feature | Release |
|---|---|---|---|
| 1 | Create playlists | Playlist editor: create, rename, duplicate, delete, reorder (drag and drop), add songs and slides | MVP |
| 2 | Song library | Library with search (title, first line, lyrics, CCLI number) and tag filter. **Decision (2026-11-25): no bundled hymns.** The library starts empty; churches add songs under their own CCLI licence. | MVP ✅ |
| 3 | Add new songs | Song editor: title, author, copyright, CCLI song number, licence, tags, lyrics. Credits shown on the song's first slide. | MVP ✅ |
| 4 | Verse, chorus, pre-chorus, etc. | Section types + arrangement order (see §5) | MVP |
| 5 | Other slides (image, text, etc.) | Slide types: text, image, video, blank, countdown, scripture (later) | v1.0 |
| 6 | Church icon on slides | Church profile with logo, placement, size, opacity | MVP |
| 7 | Different backgrounds | Themes: solid color, gradient, image, looping video; per-playlist and per-song override | MVP |
| 8 | Keyboard slideshow | Operator view + output window, shortcuts for slides and songs | MVP |
| 9 | Other nice features | See §8 (roadmap) | v1.x |
| 10 | Export / import database | Export and import of songs, playlists, themes | v1.0 ✅ |
| 11 | Shareable app file | `.wfpack` file: double-click to import (see §7) | v1.0 ✅ |

---

## 4. Core user flows

### 4.1 First run
1. App opens with an empty song library and an empty "Sunday service" playlist.
2. A one-screen setup asks for **church name** and **logo** (both optional, skippable).
3. The user lands on the **Library + Playlist** screen.

### 4.2 Build a service
1. **New playlist** → name it ("Sunday 30 Nov").
2. Search the library (`amazing` → *Amazing Grace*) → press **Add** (or drag) into the playlist.
3. Add a text slide ("Welcome"), an image slide (announcements poster), a blank slide.
4. Drag items to reorder. Pick a theme for the whole playlist, optionally per item.

### 4.3 Present
1. Press **Present** (F5). The app detects the second display and opens a fullscreen **output window** there. The operator window shows a control view.
2. Operator uses the keyboard to move through slides and songs.
3. `B` blacks out the screen, `L` shows only the logo, `Esc` ends the slideshow.

### 4.4 Add a new song
1. **New song** → title, author, copyright, tags.
2. Paste lyrics, mark sections (see §5). Live preview shows how the slides will split.
3. Save; the song is now in the library, flagged as "custom".

### 4.5 Share
1. **File → Export pack…** → choose what to include (custom songs, playlists, themes, media, church profile).
2. Send the `.wfpack` file by email, WhatsApp or USB stick.
3. The receiver double-clicks it. The app shows a preview of the contents and an **Import** button.

---

## 5. Song model (like EasySlides)

### 5.1 Section types

`Verse` · `Chorus` · `Pre-chorus` · `Bridge` · `Intro` · `Interlude` · `Outro/Ending` · `Tag` · `Refrain` · `Other`

Each section has: a **type**, an optional **number/label** (Verse 1, Verse 2…), and its **lyrics lines**.

### 5.2 Arrangement

A song stores its sections **once**, plus an **arrangement**: the order they are sung.

```
Sections:   V1, V2, V3, C
Arrangement: V1 → C → V2 → C → V3 → C
```

- Chorus is written once and repeated automatically.
- The user can override the arrangement per playlist item ("skip verse 3 today").

### 5.3 Quick lyric entry

To make adding songs fast, the editor accepts plain text with simple markers:

```
[Verse 1]
Amazing grace, how sweet the sound
That saved a wretch like me

[Chorus]
...
```

A blank line = new slide. The editor also lets users click a button to insert section types, and shows the result as slide thumbnails.

### 5.4 Slide splitting

- Manual: blank line = new slide.
- Automatic option: split a section when it exceeds *N* lines (default 4).
- **Auto-fit text**: the renderer shrinks font size so text always fits the slide, with a min size warning in the editor.

### 5.5 Song metadata

Title, alternate titles, first line, author/lyricist, composer, tune name, year, copyright notice, **license status** (`public-domain`, `custom/user-owned`, `licensed — user's responsibility`), source, tags/themes, language, notes.

---

## 6. Slide types

| Type | Description |
|---|---|
| **Song slide** | Generated from song sections (auto) |
| **Text slide** | Title + body, simple formatting (bold, italic, alignment, size) |
| **Image slide** | Fit / fill / center; optional caption |
| **Video / loop slide** | Local video file, loop or play once (v1.x) |
| **Blank / black** | Clears the screen |
| **Logo slide** | Church logo on background |
| **Countdown** | "Service starts in 05:00" (v1.x) |
| **Scripture** | Bible verse slide, using public-domain translations such as KJV/WEB (v1.x) |
| **Announcement list** | Several short lines or bullet points (v1.x) |

Every slide can inherit the playlist theme or override it.

### Themes

A **theme** controls:
- Background: solid color, gradient, image, or looping video, with optional dark overlay for readability.
- Text: font, size range, color, shadow/outline, alignment, line spacing.
- Safe margins (so text isn't cut off on bad projectors).
- Logo: position (4 corners/center), size, opacity. Can be disabled per slide.
- Aspect ratio: 16:9 default, 4:3 supported.

The app ships with ~8 bundled themes and a set of **royalty-free backgrounds** (CC0 or similar; sources tracked in a `LICENSES` file).

---

## 7. Sharing format: `.wfpack`

The key to "plug and play". One file, double-click to import.

### 7.1 Structure

A `.wfpack` is a **ZIP archive** with a fixed layout:

```
my-church.wfpack
├── manifest.json        # format version, app version, title, author, created date, contents summary
├── songs.json           # custom songs (sections, arrangements, metadata)
├── playlists.json       # playlists and their items
├── themes.json          # themes
├── church.json          # church profile (name, logo ref, defaults)   [optional]
└── media/
    ├── 3f9a…c1.png      # images, logos, backgrounds, named by SHA-256 of content
    └── a7d2…09.mp4
```

### 7.2 Rules

- **Stable IDs:** every song/playlist/theme has a UUID, plus a content hash. This enables safe re-import and duplicate detection.
- **Versioned:** `manifest.formatVersion` with migrations, so old packs keep working in new versions.
- **Selective export:** user chooses what to include (e.g. only "Playlist X and the songs and media it uses").
- **Import preview:** shows counts and names ("12 songs, 2 playlists, 5 images"), with a choice for conflicts: *skip existing*, *keep both*, *replace*.
- **Never overwrites silently**; import can be undone (the app takes an automatic backup before import).
- **Security:** reject zip-slip paths, cap total size and file count, only allow image/video/font types in `media/`, validate JSON against a schema, never execute anything from a pack.
- **File association:** the installer registers `.wfpack` on Windows and macOS so double-click opens the app and starts the import.

### 7.3 Whole-library backup

Separate from packs: **Backup / Restore** of the entire local database and media folder (also a `.wfpack` with "everything" selected), plus an automatic rolling backup in the app data folder.

### 7.4 Interoperability (later)

- **OpenLyrics** (open XML song standard) import/export, so songs can be exchanged with other free tools.
- Plain-text and CSV import of songs.
- Investigate EasySlides import (their file format needs reverse engineering — verify before promising).

---

## 8. Roadmap

### MVP — "Sing on Sunday" (target: ~6–8 weeks of part-time work)
- Library browser with search (title, first line, author, tag).
- ~~Starter set of public-domain hymns~~ — dropped: songs are added by each church under its CCLI licence.
- Song editor with sections and arrangement.
- Playlist create/edit/reorder.
- Output window on second display + operator view.
- Keyboard navigation (see §9).
- Themes with solid/gradient/image backgrounds; church logo overlay.
- Windows and macOS installers.

### v1.0 — "Share it"
- `.wfpack` export/import, backup/restore, file association.
- Text, image, blank slides; countdown optional.
- Song import from plain text / OpenLyrics files.
- Video loop backgrounds.
- Undo/redo in editors; auto-save.
- Auto-update.
- User documentation and a short onboarding tour.

### v1.x — Nice-to-have ideas
Ordered roughly by value to effort:

1. **Scripture slides** with public-domain Bibles (KJV, WEB, ASV), search by reference.
2. **Print/PDF** of the playlist or lyric sheets for musicians.
3. **Chords and transposition** (ChordPro-style), with a musician-facing "stage view".
4. **Stage display / confidence monitor** window showing the current and next slide.
5. **Phone remote:** the app serves a tiny local web page; scan a QR code to control slides from a phone on the same Wi-Fi.
6. **OBS / livestream output:** local URL for a transparent lower-third lyrics overlay as an OBS browser source.
7. **Song import from text/PDF paste** with auto section detection.
8. **Service templates** (Welcome → Songs → Scripture → Sermon → Offering → Closing).
9. **Song history:** which songs were used when ("last sung" column) to help rotate songs.
10. **More languages** for the UI and hymn library (Spanish, Portuguese, Irish, etc.), and per-song language tags.
11. **Presenter timer / service clock.**
12. **PowerPoint import** (convert slides to images).
13. **Dark mode** for the operator view, helpful in dim sanctuaries.
14. **Community pack gallery:** a curated list of downloadable `.wfpack` files hosted on GitHub.

---

## 9. Presenter keyboard shortcuts (default)

| Key | Action |
|---|---|
| `→` / `Space` / `PageDown` | Next slide |
| `←` / `Backspace` / `PageUp` | Previous slide |
| `↓` or `N` | Next song / item |
| `↑` or `P` | Previous song / item |
| `Home` / `End` | First / last slide of the current item |
| `1`–`9` | Jump to section (verse 1, 2, chorus…) of the current song |
| `B` | Black screen toggle |
| `W` | White screen toggle |
| `L` | Logo-only screen toggle |
| `F` | Freeze output (operator can prepare next slide) |
| `F5` | Start presenting |
| `Esc` | Stop presenting |

Shortcuts are listed in a help overlay (`?`) and are remappable in settings (v1.x). Also supports presentation clickers, which send arrow/PageUp/PageDown keys.

---

## 10. Content: the public-domain hymn library

> **Decision (2026-11-25): not doing this for now.** The app ships with no songs. Each church adds its own songs under its CCLI licence (song editor + CCLI song number + credits on the first slide). This section is kept as reference in case a public-domain pack is offered later, for example as an optional `.wfpack` download.

This is the most legally sensitive part, so it has its own process.

### 10.1 Rules for inclusion

A hymn may be bundled only if **all** of these hold:

1. The **lyrics** are in the public domain. Tunes do not matter for lyrics-only slides, but note them as metadata.
2. The author **died before 1955** (so the text is public domain in life+70 countries, such as the EU/UK/Ireland, as well as in the US).
3. It is **not a modern translation or alteration**. Many classic hymns exist in English only through later, still-copyrighted translations or rewrites.
4. The exact **version of the text** is recorded with its source.
5. Each entry stores `source`, `author`, `year`, `licenseStatus = public-domain`, and the person who verified it.

### 10.2 Examples of the kind of songs and the traps

| Fine to include (typical) | Check carefully |
|---|---|
| *Amazing Grace* (Newton, 1779) | *How Great Thou Art* — the common English text (Stuart Hine) is **copyrighted** |
| *Holy, Holy, Holy* (Heber) | *Great Is Thy Faithfulness* — verify publication/renewal and author's death date for non-US |
| *It Is Well with My Soul* (Spafford) | *In Christ Alone* — modern, copyrighted, **exclude** |
| *Rock of Ages* (Toplady) | Modernised "updated language" versions of old hymns — **exclude** |
| *A Mighty Fortress Is Our God* (Luther; use a pre-1900 translation) | Newer hymnal translations — verify each |
| *Be Thou My Vision* (Hull translation, 1912; Hull died 1935) — verify | Altered verses in newer hymnals |

> This table is a guide to the *kind* of checking needed, not a legal clearance. Every single entry gets verified before it ships.

### 10.3 Sources for building the list

- Hymnary.org (metadata, first lines, authors, dates — use for research and verification, respect its terms)
- Christian Classics Ethereal Library (CCEL)
- Project Gutenberg and Wikisource (old hymnals, scanned and transcribed)
- Old public-domain hymnals (e.g. Spurgeon's *Our Own Hymn Book*, Watts, Wesley collections, *Olney Hymns*)

### 10.4 Pipeline

1. Build a candidate list (CSV: title, author, death year, source link).
2. Fetch/transcribe the text from a public-domain source; normalise into the song JSON schema.
3. A second person verifies author dates and text version.
4. Add to `data/hymns/*.json`; a **validation script** in CI checks schema, required license metadata and duplicate titles.
5. The built library is packed into the app as a read-only database that is *seeded* into the user's library at first run (the user can edit copies; the originals stay restorable).

### 10.5 Users' own songs

The app tells users clearly that adding copyrighted songs is their responsibility, and offers a **copyright/license field** on every song (e.g. CCLI number). No copyrighted songs are shipped with the app.

---

## 11. Technology

### 11.1 Recommendation

| Layer | Choice | Why |
|---|---|---|
| **App shell** | **Tauri 2** (Rust core + system webview) | Small installers (~10–20 MB vs 100+ MB for Electron), low RAM, native Windows and macOS builds, multi-window and monitor APIs, built-in file association, updater and bundler |
| **UI** | **React + TypeScript + Vite** | Large ecosystem and community; type safety for the shared song/slide models |
| **Styling** | **Tailwind CSS** + small component kit (e.g. Radix UI primitives) | Fast, consistent, accessible UI |
| **State** | **Zustand** | Minimal boilerplate; good for presenter state shared via events |
| **Drag and drop** | **dnd-kit** | Reordering playlist items and sections |
| **Local database** | **SQLite** (via Rust `rusqlite` or `tauri-plugin-sql`) | Single local file, fast search (FTS5 full-text), easy backups, no server |
| **Search** | SQLite **FTS5** | Instant search by title, lyrics and first line |
| **Slide rendering** | **HTML/CSS** in the output window, with an auto-fit-text algorithm | Crisp text at any resolution, themeable, video backgrounds via `<video>` |
| **Pack files** | ZIP (Rust `zip` crate) + JSON validated with a schema (e.g. Zod / JSON Schema) | Open, inspectable, easy to debug and share |
| **Packaging** | Tauri bundler → **NSIS/MSI** for Windows, **universal `.dmg`** for macOS (Apple Silicon + Intel) | Standard installers |
| **CI/CD** | **GitHub Actions** matrix (Windows + macOS runners) | Automated builds, tests and releases |
| **Tests** | Vitest (logic), Playwright (UI), `cargo test` (Rust) | Covers editor, arrangement logic, pack import/export |
| **Licence of the code** | MIT or Apache-2.0 (hymn dataset with its own provenance file) | Max reuse by churches and contributors |

**Alternative considered: Electron.** Pure TypeScript (no Rust to learn), consistent Chromium on every OS, very mature multi-display support. Cost: much larger installer and memory use. It is a sensible fallback if the Rust learning curve is too steep, and the React UI would carry over almost unchanged.

### 11.2 Architecture

```
┌──────────────────────── Tauri app ────────────────────────┐
│                                                           │
│  Rust core                                                │
│   ├─ SQLite access (songs, playlists, themes, settings)   │
│   ├─ Pack export/import (zip, validation, migrations)     │
│   ├─ Media store (copy, hash, downscale images)           │
│   ├─ Window manager (operator + output on chosen monitor) │
│   └─ File association, updater, backups                   │
│                  ▲ commands / events ▼                    │
│  ┌───────────────────────┐   ┌─────────────────────────┐  │
│  │ Operator window       │   │ Output window           │  │
│  │ (React)               │   │ (React, minimal)        │  │
│  │ library, editors,     │──▶│ renders current slide   │  │
│  │ playlist, controls    │   │ fullscreen on 2nd screen│  │
│  └───────────────────────┘   └─────────────────────────┘  │
└───────────────────────────────────────────────────────────┘
```

- The **operator window** owns presentation state (current playlist, item, slide, blackout flag). On each change it emits one small event with the *resolved slide* (text/media/theme) to the **output window**, which only renders. This keeps the output simple and robust.
- The output window **preloads** the next slide's media to avoid flashes.
- Everything is stored under the OS app-data folder (`%APPDATA%` on Windows, `~/Library/Application Support` on macOS). Media is stored by content hash, which de-duplicates it and makes packs trivial.

### 11.3 Data model (simplified)

```
Song(id, title, altTitles, author, composer, tune, year, copyright,
     licenseStatus, language, tags, source, isBundled, createdAt, updatedAt)
Section(id, songId, type, label, lines/lyrics, order)
Arrangement(id, songId, name, sectionOrder[])
Playlist(id, name, date, notes, themeId)
PlaylistItem(id, playlistId, kind[song|slide], refId, arrangementOverride, themeOverride, order)
Slide(id, kind[text|image|video|blank|countdown|scripture], content, mediaRef, themeOverride)
Theme(id, name, background{type, value, overlay}, text{...}, margins, logo{pos,size,opacity}, aspect)
Media(hash, kind, filename, mime, size)
ChurchProfile(name, logoMediaHash, defaultThemeId)
Settings(key, value)
```

Songs, playlists, slides and themes use **UUIDs** so they merge cleanly between machines.

### 11.4 Cross-platform notes

- **Displays:** use monitor enumeration to choose the output screen; remember the choice; fall back to a windowed output if only one screen is available (useful for rehearsal).
- **macOS fullscreen:** use borderless fullscreen windows rather than native Spaces fullscreen, to avoid the second screen going blank.
- **Webview differences:** Windows uses WebView2 (Chromium), macOS uses WKWebView (Safari engine). Test CSS and video on both. Standardise on **H.264 MP4** for video backgrounds, and convert or warn on import.
- **Fonts:** bundle a few open-licence (OFL) fonts so slides look the same on every machine and in every shared pack.
- **Code signing:** unsigned apps trigger Windows SmartScreen and macOS Gatekeeper warnings. Plan: document the workaround for the first releases; get an Apple Developer ID (~$99/yr) for notarisation, and consider Windows signing via a free/low-cost option (e.g. SignPath for open-source projects, or Azure Trusted Signing) once the app has users.
- **Auto-update:** Tauri updater, fed by GitHub Releases.

---

## 12. Non-functional requirements

- **Performance:** slide change under 50 ms; library search under 100 ms for 5,000 songs; app start under 3 s on a mid-range laptop.
- **Reliability:** auto-save every edit; automatic backup before imports and upgrades; the presenter never crashes the output window (the output keeps the last slide if the operator window errors).
- **Offline:** 100% functional without internet; update checks fail silently.
- **Privacy:** no telemetry, no accounts. Crash reports, if ever added, are opt-in.
- **Accessibility:** keyboard navigable UI, sufficient contrast, scalable UI text, high-contrast default themes for the projector.
- **Internationalisation:** UI strings externalised from day one (English first), Unicode lyrics, right-to-left support considered later.
- **Footprint:** installer under ~30 MB (excluding optional background pack).

---

## 13. Suggested repository layout

```
worship-free/
├─ PRODUCT_PLAN.md
├─ README.md
├─ LICENSE
├─ src/                    # React UI (operator + output)
│   ├─ features/library/ songs/ playlist/ present/ themes/ packs/
│   ├─ components/
│   └─ lib/                # arrangement logic, slide splitting, auto-fit
├─ src-tauri/              # Rust core
│   ├─ src/db/ packs/ media/ windows/
│   └─ tauri.conf.json
├─ data/
│   ├─ hymns/              # one JSON per hymn + provenance
│   ├─ backgrounds/        # bundled royalty-free images (with LICENSES)
│   └─ schema/             # JSON schemas (song, pack, theme)
├─ scripts/                # validate-hymns, build-seed-db
├─ docs/                   # user guide, pack format spec
└─ .github/workflows/      # CI: test, build Windows+macOS, release
```

---

## 14. Milestones and acceptance criteria

| Milestone | Deliverable | Done when |
|---|---|---|
| **M0 — Foundation** | Tauri + React app boots on Windows and macOS; CI builds both | Installer runs on both OSes |
| **M1 — Library & songs** | Search, song editor with sections/sequence (done, stored in an IndexedDB database, one row per record; could move to SQLite behind `src/lib/db.ts`) | Add a song, find it by search, preview slides |
| **M2 — Playlists** | Create/reorder playlists, add songs | Build a 6-item service and reopen it after restart |
| **M3 — Presenting** | Output window on 2nd monitor, keyboard shortcuts, B/W/L toggles | Run a full service with keyboard only, no mouse |
| **M4 — Look & feel** | Themes, backgrounds, church logo, auto-fit text | Logo and chosen background appear on every slide |
| **M5 — Other slides** | Text, image, blank slides | Mixed playlist presents correctly |
| **M6 — Packs** | `.wfpack` export/import, backup/restore, file association | Pack made on Windows imports cleanly on macOS (and vice versa) |
| **M7 — Content** | Bundled backgrounds (no bundled songs; see §10) | Licence audit of bundled images complete |
| **M8 — v1.0 release** | Docs, updater, signed or documented installers | Two real churches have used it on a Sunday |

### MVP "definition of done" test

> A volunteer who has never seen the app installs it, adds three hymns and a welcome text slide to a new playlist, sets the church logo, projects it on a second screen and moves through everything with the keyboard — in under 10 minutes, without help.

---

## 15. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| **Copyright mistakes in the hymn list** | Legal exposure, loss of trust | Strict inclusion rules (§10), two-person verification, provenance recorded per song, easy takedown process |
| **Rust/Tauri learning curve** | Slower start | Keep Rust code thin (DB, files, windows); fall back to Electron if blocked |
| **Webview differences (WebView2 vs WKWebView)** | Visual bugs, video not playing on one OS | Test on both from M0; fix a standard video format; bundle fonts |
| **Multi-monitor quirks (especially macOS)** | Output on wrong screen/blank | Borderless windows, explicit monitor picker, test on real hardware early |
| **Unsigned installers scare users** | Low adoption | Clear install guide; pursue signing once usage justifies it |
| **Large packs with video** | Hard to share by email | Show pack size at export; option to exclude media; downscale images; link to external hosting |
| **Malicious or corrupt packs** | Security, data loss | Strict validation, size limits, no executable content, auto-backup before import |
| **Scope creep ("cool features")** | MVP never ships | Hold the MVP list in §8; everything else waits for v1.x |

---

## 16. Open questions for the product owner

1. **Name:** keep "WorshipFree" or choose a final name (check trademarks and domain availability)?
2. **Code licence:** MIT/Apache (permissive) or GPL (keeps forks open)?
3. **Tech comfort:** are you happy to work with Tauri (Rust + React), or would you prefer the all-TypeScript Electron route for easier contributions?
4. **Aspect ratio:** is 16:9 enough for v1, or do your target churches still use 4:3 projectors?
5. **Legal jurisdiction:** which country's copyright law matters most for the bundled library? (The plan assumes the stricter "author died before 1955" rule so it is safe in most places.)
6. **EasySlides import:** do you have sample EasySlides files so we can check whether import is feasible?
7. **Who verifies hymns:** who can help review the public-domain checks?
8. **Hosting:** is GitHub (code, releases, community pack list) acceptable?

---

## 17. Immediate next steps

1. Confirm the open questions above (especially tech stack and name).
2. Scaffold the repository (Tauri 2 + React + TS) and get CI building on Windows and macOS (**M0**).
3. Define JSON schemas for songs, themes and packs, since everything else depends on them.
4. Start the hymn candidate list (CSV with source and author death year) in parallel, since content verification takes the longest.
5. Build a clickable prototype of the **presenter flow** (operator view + output window) first, as it is the riskiest, most visible part.
