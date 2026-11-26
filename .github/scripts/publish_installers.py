"""Publish completed Windows and macOS builds and propose their website URLs."""

import argparse
import base64
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
import tempfile
from urllib.parse import urlencode


SITE = "felipe-silvestre-morais/worship-free-site"
REPO = f"repos/{SITE}"
LINKS_FILE = "links.js"
STABLE_VERSION = re.compile(r"(?:0|[1-9][0-9]*)(?:\.(?:0|[1-9][0-9]*)){2}")
APP_CONFIG = Path(__file__).resolve().parents[2] / "src-tauri" / "tauri.conf.json"
ASSETS = {
    "windows": ("WorshipFree-windows", ".exe", "WorshipFree-Windows-setup.exe"),
    "windows_msi": ("WorshipFree-windows", ".msi", "WorshipFree-Windows.msi"),
    "macos": ("WorshipFree-macos", ".dmg", "WorshipFree-macOS.dmg"),
}


def github(endpoint, method="GET", payload=None, paginate=False):
    command = ["gh", "api", "--method", method, endpoint]
    if payload is not None:
        command.extend(["--input", "-"])
    if paginate:
        command.extend(["--paginate", "--slurp"])
    response = subprocess.run(
        command,
        input=json.dumps(payload) if payload is not None else None,
        capture_output=True,
        encoding="utf-8",
        check=True,
    )
    data = json.loads(response.stdout)
    return [item for page in data for item in page] if paginate else data


def release_tag(version, ref_type, ref_name):
    if not STABLE_VERSION.fullmatch(version):
        raise ValueError(f"Expected a stable app version such as 0.1.0. Found {version}.")
    tag = f"v{version}"
    if ref_type == "tag" and ref_name != tag:
        raise ValueError(f"Git tag {ref_name} must match the app version {tag}.")
    return tag


def stable_tag_version(tag):
    if tag.startswith("v") and STABLE_VERSION.fullmatch(tag[1:]):
        return tuple(map(int, tag[1:].split(".")))
    return None


def stage_installers(artifacts, staging):
    installers = {}
    for key, (folder, extension, filename) in ASSETS.items():
        matches = sorted((artifacts / folder).rglob(f"*{extension}"))
        if len(matches) != 1 or not matches[0].is_file() or not matches[0].stat().st_size:
            raise ValueError(f"Expected one non-empty {extension} installer in {folder}. Found {len(matches)} matches.")
        installers[key] = staging / filename
        shutil.copyfile(matches[0], installers[key])
    return installers


def completed_assets(release, tag, installers):
    uploaded = {
        asset["name"]: asset
        for asset in release["assets"]
        if asset["state"] == "uploaded" and asset["size"] > 0
    }
    for path in installers.values():
        if path.name not in uploaded:
            raise ValueError(f"Release {tag} is missing the completed asset {path.name}.")
    return {key: uploaded[path.name] for key, path in installers.items()}


def publish_release(tag, default_branch, installers):
    releases = github(f"{REPO}/releases?per_page=100", paginate=True)
    current_version = stable_tag_version(tag)
    latest_version = current_version
    for item in releases:
        if item["draft"] or item["prerelease"]:
            continue
        version = stable_tag_version(item["tag_name"])
        if version is not None:
            latest_version = max(latest_version, version)
    update_website = latest_version == current_version

    release = next((item for item in releases if item["tag_name"] == tag), None)
    if release is None:
        release = github(f"{REPO}/releases", "POST", {
            "tag_name": tag,
            "target_commitish": default_branch,
            "name": f"Worship Free {tag}",
            "body": (
                f"Worship Free {tag} for Windows and macOS.\n\n"
                "- Windows: setup EXE or MSI package.\n"
                "- macOS: universal DMG for Apple Silicon and Intel Macs.\n"
            ),
            "draft": True,
        })
    if release["prerelease"]:
        raise ValueError(f"Release {tag} is marked as a prerelease.")

    if release["draft"]:
        subprocess.run([
            "gh", "release", "upload", tag, "--repo", SITE, "--clobber",
            *(str(path) for path in installers.values()),
        ], check=True)
        endpoint = f"{REPO}/releases/{release['id']}"
        completed_assets(github(endpoint), tag, installers)
        release = github(endpoint, "PATCH", {
            "draft": False,
            "make_latest": "true" if update_website else "false",
        })
    else:
        print(f"Reusing the published release for {tag}.")

    urls = {}
    for key, asset in completed_assets(release, tag, installers).items():
        url = f"https://github.com/{SITE}/releases/download/{tag}/{asset['name']}"
        if asset["browser_download_url"] != url:
            raise ValueError(f"Unexpected public download URL for {asset['name']}.")
        subprocess.run([
            "curl", "--head", "--location", "--fail", "--silent", "--show-error",
            "--retry", "3", "--retry-all-errors", "--max-time", "30", "--output", os.devnull, url,
        ], check=True)
        urls[key] = url
    print(f"Public release: {release['html_url']}")
    return release["html_url"], urls, update_website


def update_links(source, urls):
    destinations = re.search(r"^const destinations = \{\r?\n(.*?)^\};", source, re.MULTILINE | re.DOTALL)
    if not destinations:
        raise ValueError(f"Could not find the download settings in {LINKS_FILE}.")

    settings = destinations[1]
    for platform in ("windows", "macos"):
        pattern = rf'(^[ \t]*{platform}:[ \t]*)"(?:[^"\\\r\n]|\\.)*"(?=[ \t]*,)'
        settings, count = re.subn(
            pattern,
            lambda match: match[1] + json.dumps(urls[platform]),
            settings,
            flags=re.MULTILINE,
        )
        if count != 1:
            raise ValueError(f"Expected one {platform} download setting in {LINKS_FILE}. Found {count}.")
    return source[:destinations.start(1)] + settings + source[destinations.end(1):]


def read_links(branch):
    query = urlencode({"ref": branch})
    file = github(f"{REPO}/contents/{LINKS_FILE}?{query}")
    return file["sha"], base64.b64decode(file["content"]).decode("utf-8")


def open_website_pr(tag, base, release_url, urls):
    _, source = read_links(base)
    if update_links(source, urls) == source:
        print(f"The website already links to {tag}.")
        return

    branch = f"automation/installer-links-{tag}"
    query = urlencode({"base": base, "head": f"{SITE.split('/')[0]}:{branch}", "state": "all"})
    prs = github(f"{REPO}/pulls?{query}")
    if prs:
        print(f"Existing website PR ({prs[0]['state']}): {prs[0]['html_url']}")
        return

    refs = github(f"{REPO}/git/matching-refs/heads/{branch}")
    ref_name = f"refs/heads/{branch}"
    if not any(ref["ref"] == ref_name for ref in refs):
        head = github(f"{REPO}/git/ref/heads/{base}")["object"]["sha"]
        github(f"{REPO}/git/refs", "POST", {"ref": ref_name, "sha": head})

    sha, source = read_links(branch)
    updated = update_links(source, urls)
    title = f"Update Worship Free downloads to {tag}"
    if source != updated:
        github(f"{REPO}/contents/{LINKS_FILE}", "PUT", {
            "message": title,
            "content": base64.b64encode(updated.encode("utf-8")).decode("ascii"),
            "sha": sha,
            "branch": branch,
        })
    pr = github(f"{REPO}/pulls", "POST", {
        "title": title,
        "head": branch,
        "base": base,
        "body": (
            f"Point the download buttons at [Worship Free {tag}]({release_url}).\n\n"
            f"- [Windows setup EXE]({urls['windows']})\n"
            f"- [macOS universal DMG]({urls['macos']})\n"
            f"- [Windows MSI]({urls['windows_msi']}) is available on the release page.\n"
        ),
    })
    print(f"Website PR: {pr['html_url']}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("artifacts", type=Path, help="Directory containing both workflow artifact folders")
    args = parser.parse_args()
    version = json.loads(APP_CONFIG.read_text(encoding="utf-8"))["version"]
    try:
        tag = release_tag(version, os.getenv("GITHUB_REF_TYPE"), os.getenv("GITHUB_REF_NAME"))
        with tempfile.TemporaryDirectory(prefix="worship-free-installers-") as temporary:
            installers = stage_installers(args.artifacts, Path(temporary))
            site = github(REPO)
            if site["visibility"] != "public":
                raise ValueError(f"{SITE} must be public for visitors to download the installers.")
            base = site["default_branch"]
            release_url, urls, update_website = publish_release(tag, base, installers)
            if update_website:
                open_website_pr(tag, base, release_url, urls)
            else:
                print(f"Website PR skipped because a newer version than {tag} is already public.")
    except subprocess.CalledProcessError as error:
        raise SystemExit((error.stderr or str(error)).strip()) from error
    except ValueError as error:
        raise SystemExit(str(error)) from error


if __name__ == "__main__":
    main()
