# Releasing Worship Free

The **Build installers** workflow builds and tests the Windows and macOS installers. It publishes the EXE, MSI and universal DMG as assets on the [public website repository](https://github.com/felipe-silvestre-morais/worship-free-site/releases). The private app repository keeps the workflow artifacts.

## Configure the workflow

Create a [fine-grained GitHub token](https://github.com/settings/personal-access-tokens/new) for the public `worship-free-site` repository only. Give it **Contents** and **Pull requests** read/write access. Save it as `WORSHIP_FREE_SITE_TOKEN` in the [private app repository’s Actions secrets](https://github.com/felipe-silvestre-morais/worship-free/settings/secrets/actions). Renew the secret when the token expires.

## Publish a version

1. Run **Build installers** from the default branch with **Bump the patch version, publish installers and open a website PR** selected. GitHub commits and tags the next patch version automatically, for example `0.1.1` to `0.1.2`.
2. After both builds pass, the workflow uploads the EXE, MSI and DMG to a draft, publishes it, and checks that all three URLs are publicly accessible. It opens a website PR for the EXE and DMG download buttons. The MSI is also available on the release page.
3. Review and merge the website PR to update the GitHub Pages download buttons.

Unselect the publishing option to build artifacts without changing the version. To choose a specific version, update the npm, Cargo and Tauri version files together, merge that change, and push the matching stable tag, such as `v0.2.0`.

If a build or publication fails, use **Re-run failed jobs** or **Re-run all jobs** on the same run. Either option keeps the reserved version and reuses any release or website PR already created for it. A fresh manual publishing run reserves a new version. An older release that finishes after a newer one can still publish installers, and the newer release keeps its latest status and website links. A closed website PR can be reopened on GitHub.
