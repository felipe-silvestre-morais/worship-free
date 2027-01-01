# Releasing Worship Free

The **Build installers** workflow builds and tests the Windows and macOS installers. It publishes the EXE, MSI and universal DMG as assets on the [public website repository](https://github.com/felipe-silvestre-morais/worship-free-site/releases). The app repository keeps the workflow artifacts.

## Configure the workflow

Create a [fine-grained GitHub token](https://github.com/settings/personal-access-tokens/new) for the public `worship-free-site` repository only. Give it **Contents** and **Pull requests** read/write access. Save it as `WORSHIP_FREE_SITE_TOKEN` in the [app repository’s Actions secrets](https://github.com/felipe-silvestre-morais/worship-free/settings/secrets/actions). Renew the secret when the token expires.

## Publish a version

1. Run **Build installers** from the default branch with **Bump the patch version, publish installers and open a website PR** selected. GitHub commits and tags the next patch version automatically, for example `0.1.1` to `0.1.2`.
2. After both builds pass, the workflow uploads the EXE, MSI and DMG to a draft, publishes it, and checks that all three URLs are publicly accessible. It opens a website PR for the EXE and DMG download buttons. The MSI is also available on the release page.
3. Review and merge the website PR to update the GitHub Pages download buttons.

Unselect the publishing option to build artifacts without changing the version. To choose a specific version, update the npm, Cargo and Tauri version files together, merge that change, and push the matching stable tag, such as `v0.2.0`.

## Publish the hymns with music

The package is a file on its own release of the website repository. It is not part of the app release, and publishing the app does not touch it. Do this in order, and only after the owner has listened to the hymns and checked `rights` in every file of `tools/music/hymns`:

1. Merge the music feature into the default branch: the page links to the hymn files there. Build the package (see `tools/music/README.md`) and copy it to `WorshipFree-hymns-with-music.wfpack`.
2. Put it on a release that is **not** marked as latest, so the "latest" link keeps pointing at the app:
   `gh release create hymns-1 WorshipFree-hymns-with-music.wfpack -R felipe-silvestre-morais/worship-free-site --latest=false --title "Hymns with music"`
3. Copy `docs/hymns.html` and `docs/site.css` to the website repository. Nothing links to the page yet. Check the version named on the page: it must be the first app version with music.
4. Publish the app version. Its button in Settings opens that page, so the page has to be there first.
5. Test as a church would: on another computer, install the app, download the hymns from the page, and play one. Do it on a Mac too.
6. Copy the hymns section of `docs/index.html` to the website's home page. Don't copy `docs/links.js`: the website's own copy holds the installer links.

To publish changed or extra hymns, use a new release (`hymns-2`) and change the link in `hymns.html`.

## If something fails

If a build or publication fails, use **Re-run failed jobs** or **Re-run all jobs** on the same run. Either option keeps the reserved version and reuses any release or website PR already created for it. A fresh manual publishing run reserves a new version. An older release that finishes after a newer one can still publish installers, and the newer release keeps its latest status and website links. A closed website PR can be reopened on GitHub.
