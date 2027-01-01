import { existsSync, readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HYMNS_URL } from "./webPages";

const page = () => readFileSync("docs/hymns.html", "utf8").replace(/&amp;/g, "&");

describe("the page with the hymns with music", () => {
  it("is where the button in Settings goes", () => {
    expect(HYMNS_URL).toBe("https://felipe-silvestre-morais.github.io/worship-free-site/hymns.html");
    expect(existsSync("docs/hymns.html")).toBe(true);
  });

  it("has a download, and names every hymn in the package", () => {
    expect(page()).toMatch(/href="https:\/\/github\.com\/felipe-silvestre-morais\/worship-free-site\/releases\/download\/[\w-]+\/[\w-]+\.wfpack"/);
    for (const file of readdirSync("tools/music/hymns")) {
      const { title } = JSON.parse(readFileSync(`tools/music/hymns/${file}`, "utf8")) as { title: string };
      expect(page(), file).toContain(title.replace(" (with music)", "").split(" – ")[0]);
    }
  });

  it("credits the recordings", () => {
    expect(page()).toContain("Alexander Holm");
    expect(page()).toContain("https://creativecommons.org/licenses/by/3.0/");
    expect(page()).toContain("Versilian Studios");
  });

  it("says that anyone may share the hymns", () => {
    expect(page()).toContain("free for anyone to use, copy and share");
  });
});
