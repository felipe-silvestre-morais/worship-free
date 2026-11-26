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
- **Playlists:** create, rename, duplicate and delete them, reorder items by drag and drop, and add custom slides or blank slides.
- **Other slides:** custom slides made on a canvas (add text boxes, pictures, boxes, circles and icons; drag, resize, snap to guides, layer, undo; start from a layout; drop or paste pictures), scripture (paste the passage; long passages split automatically), announcements (notices with icons, date, place, details and pictures; up to 12 per slide as a list or in 2, 3 or 4 columns, or one per slide), image, video, countdown (for N minutes or until a time; moves to the next slide when it finishes) and blank.
- **Service start slide:** for before the service. A countdown stays in the corner while groups of notices (Prayer, Bible study, Men's ministry, Ladies, Children…) take turns on screen, a few seconds each. When the countdown finishes it can move to the next slide by itself.
- **Offering slide:** an encouragement or Bible verse, other ways to give (bank details, where the baskets are), and an optional QR code made from your online giving link or taken from a picture you already have.
- **Backup and sharing (`.wfpack` files):** Settings → Backup & sharing. *Back up everything* saves songs, playlists, themes, saved slides, templates, song lists, history, church settings and the pictures and videos they use in one file. *Share* picks playlists (their songs, themes and pictures come along), all songs, themes, slides, templates or the church settings. Opening a pack (or double-clicking it in the desktop app) shows what is new and what is already here before anything changes. Songs are matched by id, CCLI number, title or words, so the same song typed in on two computers isn't duplicated; exact copies are skipped, and one choice covers every one that differs: *Keep both* or *Replace mine*. A progress bar covers the app while a pack opens and imports. The last import can be undone.
- **Song packages:** Settings → Backup & sharing → *Make a song package* saves just songs (all of them, one song list, or the songs with a tag) to share with another church, without your themes or history. When it is installed, songs already there with the same title or CCLI number are skipped if they are exactly the same, and one choice (*Keep both* or *Replace mine*) covers the ones that differ; a song list that is already there gains the package's new songs. Matching uses lookup tables, so 10,000 songs install in well under a second, and the song list draws rows as you scroll.
- **Donate:** the heart button at the top (and Settings → Donate) explains that WorshipFree was made by Felipe Silvestre and that gifts go to Calvary Church, Gorey, Co. Wexford, Ireland. Set the giving link in `DONATE_URL` in `src/operator/Donate.tsx`.
- **Contact slide:** the church logo with the website, email, phone, WhatsApp, address, Instagram, Facebook, YouTube and TikTok (only the ones you fill in), and an optional QR code for the website.
- **Export:** save a playlist as a PDF (one slide per page) or a PowerPoint file, which also opens in Google Slides and Keynote. Each slide is a picture of what the projector shows; in PowerPoint the words are in the speaker notes.
- **Church profile:** name, logo with position, size and opacity, CCLI licence number (added to song credits), and default theme.
- **Themes:** solid colour, gradient, image or looping-video background, with font, colour, size, shadow and logo options. A theme can be set per playlist, per song and per playlist item. There are 18 built-in themes, light and dark; Paper (light) is the default. Duplicate one to customise it.
- **Presenting:**
  - A "now showing" view and a "next" preview, with Black, White, Logo and Freeze buttons.
  - Keyboard: 1–9 jumps to a verse, C to the next chorus, F freezes the projector. Press `?` for the full list.
  - The projector window stays in sync, and keys or a clicker work there too. In a browser, double-click the projector window to go fullscreen.
  - **Phone remote:** open Phone remote, turn it on and scan the QR code with a phone on the same Wi-Fi. The phone gets Back/Next, previous/next song, Black, Logo, Freeze and the service order. The phone must also enter a PIN (1111 to start with; change it in Settings > Phone remote, which disconnects phones until they enter the new one). After five wrong PINs, phones must wait 30 seconds. The link has a secret key; make a new link to disconnect phones. It works in the desktop app (a small server built into the app, port 7420, only while the remote is on) and in the browser with `npm run dev` / `npm run preview` (the dev server listens on the local network). The first time, the firewall may ask to allow WorshipFree (or Node.js) on private networks. In the browser version, with more than one WorshipFree window open, phones control the one used last.

Songs, playlists, themes and everything else are saved in an IndexedDB database (`src/lib/db.ts`), one row per song, playlist or theme, so only what changes is written and there is no 5 MB limit. Images and videos are in IndexedDB too. Data from older versions, which used local storage, is moved into the database the first time the new version opens (the old copy is kept as `worshipfree.app.before-database`). Each computer has its own library; move or share it with `.wfpack` files.

## Stack

Tauri 2 (Rust) · React 19 · TypeScript · Vite · Tailwind CSS 4 · Zustand · Vitest

## Landing page

The [Worship Free landing page](docs/index.html) is a static site. Open `docs/index.html` to preview it. For [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site), set **Settings → Pages → Deploy from a branch** to `main` and `/docs`.

Set the final Windows, macOS and donation URLs in [`docs/links.js`](docs/links.js). The buttons lead visitors to a coming-soon message until their links are set.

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
