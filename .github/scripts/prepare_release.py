"""Reserve and record the version for a manual installer release."""

import json
import os
from pathlib import Path
import re
import subprocess

from publish_installers import APP_CONFIG, release_tag, stable_tag_version


ROOT = APP_CONFIG.parents[1]
VERSION_FIELDS = {
    "package.json": (r'^  "version": ',),
    "package-lock.json": (
        r'^  "version": ',
        r'^    "": \{\n      "name": "worship-free",\n      "version": ',
    ),
    "src-tauri/tauri.conf.json": (r'^  "version": ',),
    "src-tauri/Cargo.toml": (r'^\[package\]\nname = "worship-free"\nversion = ',),
    "src-tauri/Cargo.lock": (r'^\[\[package\]\]\nname = "worship-free"\nversion = ',),
}


def git(*args):
    return subprocess.run(
        ["git", *args], cwd=ROOT, stdout=subprocess.PIPE, encoding="utf-8", check=True,
    ).stdout.strip()


def update_versions(version):
    updates = {}
    for filename, fields in VERSION_FIELDS.items():
        path = ROOT / filename
        contents = path.read_text(encoding="utf-8")
        for field in fields:
            contents, count = re.subn(
                rf'({field})"[^"\r\n]+"',
                lambda match: f'{match[1]}"{version}"',
                contents,
                flags=re.MULTILINE,
            )
            if count != 1:
                raise ValueError(f"Could not identify exactly one app version in {filename}.")
        updates[path] = contents

    for path, contents in updates.items():
        path.write_text(contents, encoding="utf-8", newline="\n")


def prepare_release(branch, run_id):
    marker = f"Worship Free release run {run_id}"
    remote_branch = f"refs/remotes/origin/{branch}"
    git("fetch", "origin", "--tags", f"refs/heads/{branch}:{remote_branch}")

    versions = []
    tags = git("tag", "--list", "v*", "--format=%(refname:short)%09%(contents:subject)")
    for line in tags.splitlines():
        tag, _, subject = line.partition("\t")
        version = stable_tag_version(tag)
        if version is None:
            continue
        if subject == marker:
            config = json.loads(git("show", f"{tag}:src-tauri/tauri.conf.json"))
            release_tag(config["version"], "tag", tag)
            return tag, git("rev-parse", f"{tag}^{{commit}}")
        versions.append(version)

    git("switch", "--detach", remote_branch)
    current = json.loads(APP_CONFIG.read_text(encoding="utf-8"))["version"]
    versions.append(stable_tag_version(release_tag(current, "branch", branch)))
    major, minor, patch = max(versions)
    version = f"{major}.{minor}.{patch + 1}"

    update_versions(version)
    git("config", "user.name", "github-actions[bot]")
    git("config", "user.email", "41898282+github-actions[bot]@users.noreply.github.com")
    git("add", "--", *VERSION_FIELDS)
    git("commit", "-m", f"Bump Worship Free to {version}")
    tag = f"v{version}"
    git("tag", "-a", "-m", marker, tag)

    # If the default branch changed, the atomic push leaves both remote refs unchanged.
    git("push", "--atomic", "origin", f"HEAD:refs/heads/{branch}", f"refs/tags/{tag}")
    return tag, git("rev-parse", "HEAD")


def main():
    branch = os.environ["DEFAULT_BRANCH"]
    if os.environ["GITHUB_REF"] != f"refs/heads/{branch}":
        raise SystemExit(f"Run installer publishing from the {branch} branch.")

    try:
        tag, commit = prepare_release(branch, os.environ["GITHUB_RUN_ID"])
    except (ValueError, subprocess.CalledProcessError) as error:
        raise SystemExit(str(error)) from error

    with Path(os.environ["GITHUB_OUTPUT"]).open("a", encoding="utf-8") as output:
        output.write(f"commit={commit}\n")
    print(f"Building installers for {tag} at {commit}.")


if __name__ == "__main__":
    main()
