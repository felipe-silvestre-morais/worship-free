# Contributing to WorshipFree

Thank you for helping! WorshipFree is a free, open-source worship presentation app for small churches. Every contribution helps a volunteer somewhere run Sunday morning with less stress.

You don't have to write code to help:

- **Report a bug** or **suggest an idea** in [Issues](https://github.com/felipe-silvestre-morais/worship-free/issues/new/choose).
- **Translate** the app into your language, or fix an existing translation (`src/i18n/locales/`).
- **Add public-domain hymns** to the bundled library (see [Songs and copyright](#songs-and-copyright)).
- **Improve the docs**, or answer questions in [Discussions](https://github.com/felipe-silvestre-morais/worship-free/discussions).
- **Test a release** on your church's computer and tell us what was confusing.

By taking part you agree to follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## The one rule: keep it simple

Every feature must be usable by a volunteer on Sunday morning with no training. Before adding a button, ask: would someone who has never seen the app understand it in a few seconds? If an idea makes the app more complicated, open an issue to discuss it before writing code.

The other principles, from the [product plan](PRODUCT_PLAN.md):

- **Offline and local.** No accounts, no cloud, no telemetry. The app must work with no internet.
- **Keyboard-first presenting.** The operator should never need the mouse during a service.
- **Legally safe by default.** Only verified public-domain texts are bundled.
- **Free forever.** No paywalled features.

## Set up your computer

You need [Node.js](https://nodejs.org) (current LTS) and Git.

```powershell
git clone https://github.com/<your-username>/worship-free.git
cd worship-free
npm install
npm run dev
```

Open <http://localhost:1420>. Most of the app works in the browser, so you don't need Rust for UI, translation or library changes.

To run the **desktop app** (projector window, phone remote, saving files), also install [Rust](https://rustup.rs):

- **Windows:** Visual Studio Build Tools 2022 with the "Desktop development with C++" workload.
- **macOS:** `xcode-select --install`.
- **Linux:** the [Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```powershell
npm run tauri:dev
```

## Make a change

1. **Find or open an issue** so others know what you're working on. Issues labelled [`good first issue`](https://github.com/felipe-silvestre-morais/worship-free/labels/good%20first%20issue) are a good start.
2. **Fork** the repository and create a branch: `git switch -c fix-song-search`.
3. **Make your change.** Keep a pull request to one topic; small PRs are reviewed faster.
4. **Check it** before you push:

   ```powershell
   npm run typecheck
   npm test
   ```

   If you changed Rust code in `src-tauri/`, also run `cargo test --manifest-path src-tauri/Cargo.toml`.
5. **Open a pull request** against `main` and fill in the template. Add a screenshot for anything visible.

GitHub runs the same checks on every pull request.

## Code guidelines

- **TypeScript + React 19**, state in Zustand, styles with Tailwind CSS 4. Follow the style of the file you're editing.
- **Logic goes in `src/lib/`** with unit tests next to it (`*.test.ts`, Vitest). Keep components thin.
- **All user-facing text goes through i18n.** Add new strings to `src/i18n/locales/en.ts` first, then to every other locale (the type checker makes sure none is missing). If you can't translate a string, use the English text and say so in your pull request.
- **Saved data:** if you change the shape of saved data, bump `DATA_VERSION` in `src/operator/appStore.ts` and add a migration. Never change the app identifier in `src-tauri/tauri.conf.json`; installed copies would lose their data.
- **Plain words in the UI.** Write for a volunteer, not a technician: "Black screen", not "Blank output layer".
- **Accessibility:** keyboard access, visible focus and readable contrast in both light and dark themes.

## Translations

Each language is one file in `src/i18n/locales/`. To add a language, copy `en.ts`, translate the values (not the keys), and register it next to the others in `src/i18n/core.ts`. Keep placeholders like `{name}` unchanged. Native speakers reviewing existing translations is very welcome.

## Songs and copyright

Only add songs that are **verified public domain** in every country we can reasonably check (typically: author and translator died more than 70 years ago, and the text is not a modern arrangement). Please cite your source (for example Hymnary.org) in the pull request. Do **not** add songs covered by CCLI or another licence; churches add those themselves under their own licence.

## Reporting security problems

Please don't open a public issue. See [SECURITY.md](SECURITY.md).

## Licence

WorshipFree is licensed under the [GNU GPL v3.0 or later](LICENSE). By submitting a contribution, you agree that it is licensed under the same terms and that you have the right to submit it.
