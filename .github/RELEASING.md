# Releasing Worship Free

The **Build installers** workflow builds and tests the Windows and macOS installers. It publishes the EXE, MSI and universal DMG as assets on the [public website repository](https://github.com/felipe-silvestre-morais/worship-free-site/releases). The private app repository keeps the workflow artifacts.

## Configure the workflow

Create a [fine-grained GitHub token](https://github.com/settings/personal-access-tokens/new) for the public `worship-free-site` repository only. Give it **Contents** and **Pull requests** read/write access. Save it as `WORSHIP_FREE_SITE_TOKEN` in the [private app repository’s Actions secrets](https://github.com/felipe-silvestre-morais/worship-free/settings/secrets/actions). Renew the secret when the token expires.

## Publish a version

1. Set the version in `src-tauri/tauri.conf.json` and merge the change to the app’s default branch. Each installer release needs a new stable version such as `0.1.1`.
2. Run **Build installers** with **Publish a public release and open a website download PR** selected, or push the matching app tag such as `v0.1.1`. Unselect the option for an artifact-only manual build.
3. After both builds pass, the workflow uploads all three installers to a draft, publishes it, and checks the asset URLs without signing in. It opens a website PR that points the Windows button to the EXE and the macOS button to the DMG. The MSI is also downloadable from the release page.
4. Review and merge the website PR to update the GitHub Pages download buttons.

If publishing or PR creation fails, rerun the failed jobs from the Actions run. Reruns reuse the published assets and any existing website PR for the same version. A closed website PR can be reopened on GitHub.
