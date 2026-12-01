# WorshipFree

[![License: GPL v3](https://img.shields.io/badge/license-GPL--3.0-blue.svg)](LICENSE)
[![CI](https://github.com/felipe-silvestre-morais/worship-free/actions/workflows/ci.yml/badge.svg)](https://github.com/felipe-silvestre-morais/worship-free/actions/workflows/ci.yml)
[![Contributions welcome](https://img.shields.io/badge/contributions-welcome-brightgreen.svg)](CONTRIBUTING.md)

> **WorshipFree is now open source!** The code is free for anyone to use, study, improve and share under the GPL-3.0. Developers, translators, testers and church volunteers are all welcome. See [how to contribute](#contributing).

**A free, simple worship presentation app for Windows and macOS.** Show song lyrics, scripture, announcements, pictures and videos on your projector. It works offline, and your church's library stays on your own computer.

It is built for the volunteer who runs the slides on Sunday morning and has never been trained to use it.

## What you can do

- **Songs:** a searchable library (by title, first line, lyrics or CCLI number) with song lists, tags and "last sung" history. **1,036 public-domain hymns are installed the first time you open the app**, so you can start straight away. Add your own songs under your CCLI licence.
- **Services:** build a playlist by adding songs and slides, then drag to reorder. Use section headings, and the **+** on a heading to add a slide right under it. The eye button hides an item without deleting it. Save the usual order of service as a template.
- **Slides:** custom slides (text, pictures, shapes, icons, your church logo and a background colour), scripture (with an optional title), announcements, offering with QR code, contact, image, video, countdown, a "service starts soon" slide, and blank.
- **Look:** 18 built-in themes, light and dark, with colour, gradient, picture or video backgrounds. Set a theme for the whole service, one song or one slide. Add your church logo.
- **Presenting:** a projector window plus an operator view with "now showing" and "next". Use black, white, logo and freeze screens, keyboard shortcuts or a presentation clicker. Control the slides from your phone over Wi-Fi with the **Phone remote**.
- **Backup and sharing:** save everything in one `.wfpack` file, or share songs and services with another church. Opening a pack shows what is new before anything changes, and the last import can be undone.
- **Export:** save a service as a PDF or PowerPoint file.
- **Languages:** English, German, Spanish, French, Italian and Portuguese (Brazil), with more coming.

New to the app? Click **Guide** at the top for a short tour.

## Install

Download the installer for your computer from the [WorshipFree website](https://felipe-silvestre-morais.github.io/worship-free-site/).

The app isn't signed with a paid certificate yet, so your computer may warn you the first time:

- **Windows:** click **More info → Run anyway**.
- **macOS:** open the app once, then go to **System Settings → Privacy & Security** and click **Open Anyway**.

## Your data

Everything is saved on your computer and kept when you update the app. Each computer has its own library. Move or share it with `.wfpack` files in **Settings → Backup & sharing**. Make a backup now and then.

## Keyboard shortcuts

Press `?` in the app for the full list.

| Key | Action |
|---|---|
| `→` `Space` `PageDown` | Next slide |
| `←` `Backspace` `PageUp` | Previous slide |
| `↓` `N` / `↑` `P` | Next / previous song |
| `1`–`9`, `C` | Jump to a verse / the chorus |
| `B` / `W` / `L` | Black / white / logo screen |
| `F` | Freeze the projector |
| `F5` / `Esc` | Start / stop presenting |

## Phone remote

Open **Phone remote**, turn it on and scan the QR code with a phone on the same Wi-Fi. The phone gets Back/Next, song skipping, Black, Logo, Freeze and the service order. Phones need a PIN (1111 to start with; change it in Settings). The first time, your firewall may ask you to allow WorshipFree on private networks.

## Song text format

Songs are plain text with a header above each part. A blank line inside a part starts a new slide.

```
[Verse 1]
First line
Second line

[Chorus]
...
```

Headers: Verse, Chorus, Pre-chorus, Bridge, Refrain, Intro, Interlude, Ending/Outro and Tag, with or without a number. Short forms such as `[V1]` and `[C]` work too.

## About this project

WorshipFree was built by Felipe Silvestre, using Claude AI models (Anthropic) and OpenAI models as coding assistants.

## Contributing

WorshipFree is a community project, and you don't need to be a programmer to help:

- **Found a bug or have an idea?** [Open an issue](https://github.com/felipe-silvestre-morais/worship-free/issues/new/choose).
- **Questions?** Ask in [Discussions](https://github.com/felipe-silvestre-morais/worship-free/discussions).
- **Speak another language?** Help translate the app.
- **Write code?** Pick an issue labelled [`good first issue`](https://github.com/felipe-silvestre-morais/worship-free/labels/good%20first%20issue) and send a pull request.

Read the [contributing guide](CONTRIBUTING.md) to get started, and please follow our [Code of Conduct](CODE_OF_CONDUCT.md). Security problems go to [SECURITY.md](SECURITY.md), not public issues.

## For developers

**Stack:** Tauri 2 (Rust) · React 19 · TypeScript · Vite · Tailwind CSS 4 · Zustand · Vitest

**In a browser (no Rust needed):**

```powershell
npm install
npm run dev
```

Open <http://localhost:1420>.

**As a desktop app:** also install [Rust](https://rustup.rs). On Windows add Visual Studio Build Tools 2022 with the "Desktop development with C++" workload. On macOS run `xcode-select --install`.

```powershell
npm run tauri:dev      # run the desktop app
npm run tauri:build    # build an installer
npm test               # unit tests
npm run typecheck
```

**Layout:**

```
src/
  lib/          types, slide building, presenter state, database  (unit-tested)
  components/   SlideView, shared by the preview and the projector window
  operator/     the main window: library, playlist, editors, settings
  output/       the projector window
  i18n/         translations
src-tauri/      Rust shell: config, capabilities, icons
public/packs/   the bundled hymn package
```

**Good to know:**
- Data is stored in IndexedDB (`src/lib/db.ts`). When saved data changes shape, bump `DATA_VERSION` in `src/operator/appStore.ts` and add a migration. Never change the app identifier in `src-tauri/tauri.conf.json`, or installed copies lose their data.
- The giving link is `DONATE_URL` in `src/operator/Donate.tsx`.
- Releasing installers is described in [.github/RELEASING.md](.github/RELEASING.md). The landing page lives in the [website repository](https://github.com/felipe-silvestre-morais/worship-free-site); `docs/` holds a local reference copy.
- The full product plan is in [PRODUCT_PLAN.md](PRODUCT_PLAN.md).

## License

WorshipFree is free software: you can redistribute it and/or modify it under the terms of the [GNU General Public License v3.0](LICENSE) or (at your option) any later version. The bundled hymns are in the public domain, and the bundled fonts keep their own open licences.
