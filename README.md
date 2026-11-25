# WorshipFree

A free, simple, offline worship-presentation app for Windows and macOS. See [PRODUCT_PLAN.md](PRODUCT_PLAN.md) for the full plan.

**Status:** early development. Working now:

- **Song library:** search by title, first line, lyrics or CCLI number; filter by tag. The app ships with no songs; you add your own under your CCLI licence.
- **Song lists:** named lists such as Christmas or Communion. Show all songs or one list.
- **Song history:** a song counts as sung when it is shown while presenting. The library has a "last sung" column, and can sort by longest since sung, recently sung or most sung, to help rotate songs.
- **Slides library:** make a slide once (welcome, offering, notices) and add a copy to any service. Any slide in a playlist can be saved to the library.
- **Service templates:** the usual order of a service, with section headings and empty slots for songs, readings and slides. A default "Sunday service" template is included. Start a playlist from a template, then fill the slots; the + on a song fills the first empty song slot. A playlist can be saved as a template, with its songs and readings turned into slots.
- **Song editor:** title, author, copyright, CCLI song number, licence, tags. Lyrics with section headers such as `[Verse 1]`, `[Chorus]`, `[Pre-chorus]` and `[Bridge]`, plus a live slide preview.
- **Sequence:** the order the sections are sung (e.g. `V1 C V2 C B C`). It is worked out automatically, or you can set it by clicking, dragging chips or typing. Each playlist can override the order for one service.
- **Playlists:** create, rename, duplicate and delete them, reorder items by drag and drop, and add text slides or blank slides.
- **Other slides:** text slides made on a canvas (add text boxes, pictures, boxes, circles and icons; drag, resize, snap to guides, layer, undo; start from a layout; drop or paste pictures), scripture (paste the passage; long passages split automatically), announcements (notices with icons, date, place, details and pictures; together as cards or one per slide), image, video, countdown (for N minutes or until a time; moves to the next slide when it finishes) and blank.
- **Church profile:** name, logo with position, size and opacity, CCLI licence number (added to song credits), and default theme.
- **Themes:** solid colour, gradient, image or looping-video background, with font, colour, size, shadow and logo options. A theme can be set per playlist, per song and per playlist item. There are six built-in themes; duplicate one to customise it.
- **Presenting:**
  - A "now showing" view and a "next" preview, with Black, White, Logo and Freeze buttons.
  - Keyboard: 1–9 jumps to a verse, C to the next chorus, F freezes the projector. Press `?` for the full list.
  - The projector window stays in sync, and keys or a clicker work there too. In a browser, double-click the projector window to go fullscreen.
  - **Phone remote:** open Phone remote, turn it on and scan the QR code with a phone on the same Wi-Fi. The phone gets Back/Next, previous/next song, Black, Logo, Freeze and the service order. The link has a secret key; make a new link to disconnect phones. It works in the desktop app (a small server built into the app, port 7420, only while the remote is on) and in the browser with `npm run dev` / `npm run preview` (the dev server listens on the local network). The first time, the firewall may ask to allow WorshipFree (or Node.js) on private networks. In the browser version, with more than one WorshipFree window open, phones control the one used last.

Songs and playlists are saved in the browser's local storage, and images and videos in its IndexedDB. Each browser and computer has its own copy until `.wfpack` export/import is added. SQLite storage is still to do.

## Stack

Tauri 2 (Rust) · React 19 · TypeScript · Vite · Tailwind CSS 4 · Zustand · Vitest

## Run it

### In a browser (no Rust needed)

```powershell
npm install
npm run dev
```

Open <http://localhost:1420>. Press **Present (F5)** to open the output window as a popup, or **This screen** to present full screen on the monitor you are using (Esc stops).

### As a desktop app

You also need:

- **Rust** (<https://rustup.rs>)
- **Windows:** Visual Studio Build Tools 2022 with the "Desktop development with C++" workload (WebView2 is already part of Windows 11)
- **macOS:** Xcode Command Line Tools (`xcode-select --install`)

```powershell
npm run tauri:dev      # run the desktop app
npm run tauri:build    # build an installer
```

### Other commands

```powershell
npm test               # unit tests
npm run typecheck
npm run build          # type-check and build the frontend
```

## Keyboard shortcuts (operator window)

| Key | Action |
|---|---|
| `→` `Space` `PageDown` | Next slide |
| `←` `Backspace` `PageUp` | Previous slide |
| `↓` `N` | Next song |
| `↑` `P` | Previous song (first press: back to start of this song) |
| `Home` | Start of current song |
| `B` / `W` / `L` | Black / white / logo screen |
| `F5` / `Esc` | Start / stop presenting |

## Layout

```
src/
  lib/          types, slide building, presenter state, window bridge  (unit-tested)
  components/   SlideView (shared by preview and output window)
  operator/     operator window (index.html): library, playlist, song editor, sequence editor
  output/       projector window (output.html)
src-tauri/      Rust shell: config, capabilities, icons
```

## Song text format

The editor uses plain text with a section header above each part. A blank line inside a part starts a new slide.

```
[Verse 1]
First line
Second line

[Chorus]
...
```

Recognised headers: Verse, Chorus, Pre-chorus, Bridge, Refrain, Intro, Interlude, Ending/Outro and Tag, with or without a number. Any other name becomes an "other" section. Short forms such as `[V1]` and `[C]` also work.

The app icon in `src-tauri/icons/` is a generated placeholder.
