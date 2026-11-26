import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { PIN_TRIES, remoteHub } from "./plugin";

let server: Server;
let base: string;
let hub: ReturnType<typeof remoteHub>;

beforeEach(async () => {
  hub = remoteHub();
  server = createServer((req, res) => void hub.handle(req, res, () => res.writeHead(404).end()));
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(async () => {
  hub.dispose();
  await wait();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(base + path, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });

/** Open an operator stream and collect its events. */
async function operator(id: string) {
  const controller = new AbortController();
  const res = await fetch(`${base}/__remote/commands?id=${id}`, { signal: controller.signal });
  const reader = res.body!.getReader();
  let text = "";
  const pump = (async () => {
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        text += new TextDecoder().decode(value);
      }
    } catch {
      /* aborted */
    }
  })();
  return { events: () => text, close: () => (controller.abort(), pump) };
}

const keyOf = async () => {
  const info = (await (await fetch(`${base}/__remote/info`)).json()) as { urls: string[] };
  return info.urls.length ? new URL(info.urls[0]).searchParams.get("k")! : undefined;
};
const wait = (ms = 50) => new Promise((r) => setTimeout(r, ms));

describe("phone remote server", () => {
  it("refuses phones while the remote is off, and with a wrong key", async () => {
    expect((await fetch(`${base}/remote?k=nope`)).status).toBe(403);
    await post("/__remote/settings", { enabled: true });
    expect((await post("/__remote/phone/command?k=nope", { action: "next" })).status).toBe(403);
  });

  it("refuses requests addressed to another host name (DNS rebinding)", async () => {
    const { request } = await import("node:http");
    const status = await new Promise<number>((resolve) => {
      const port = new URL(base).port;
      request({ host: "127.0.0.1", port, path: "/__remote/info", headers: { Host: `evil.example:${port}` } }, (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      }).end();
    });
    expect(status).toBe(403);
  });

  it("refuses requests from other websites", async () => {
    const res = await post("/__remote/settings", { enabled: true }, { Origin: "https://example.com" });
    expect(res.status).toBe(403);
    const info = await (await fetch(`${base}/__remote/info`)).json();
    expect(info.enabled).toBe(false);
  });

  it("sends button presses to the window in use only", async () => {
    await post("/__remote/settings", { enabled: true });
    const key = await keyOf();
    if (!key) return; // no network address on this machine
    const a = await operator("a");
    const b = await operator("b");
    await wait();

    // The first window to connect leads.
    expect((await post(`/__remote/phone/command?k=${key}&p=1111`, { action: "next" })).status).toBe(200);
    await wait();
    expect(a.events()).toContain('"action":"next"');
    expect(b.events()).not.toContain('"action":"next"');

    // Using window b makes it the one phones control.
    await post("/__remote/claim?id=b", {});
    await post(`/__remote/phone/command?k=${key}&p=1111`, { action: "black" });
    await wait();
    expect(b.events()).toContain('"action":"black"');
    expect(a.events()).not.toContain('"action":"black"');

    // Unknown buttons are refused.
    expect((await post(`/__remote/phone/command?k=${key}&p=1111`, { action: "stop" })).status).toBe(400);
    await a.close();
    await b.close();
  });

  it("asks phones for the PIN, and makes them wait after too many wrong ones", async () => {
    await post("/__remote/settings", { enabled: true });
    const key = await keyOf();
    if (!key) return;
    const a = await operator("a");
    await wait();
    expect((await post(`/__remote/phone/unlock?k=${key}`, { pin: "1111" })).status).toBe(200);
    expect((await post(`/__remote/phone/command?k=${key}`, { action: "next" })).status).toBe(401);
    expect((await post(`/__remote/phone/command?k=${key}&p=2222`, { action: "next" })).status).toBe(401);

    // The church sets its own PIN: the old one stops working.
    await post("/__remote/settings", { pin: "4321" });
    expect((await post(`/__remote/phone/unlock?k=${key}`, { pin: "1111" })).status).toBe(401);
    expect((await post(`/__remote/phone/command?k=${key}&p=4321`, { action: "next" })).status).toBe(200);

    for (let i = 0; i < PIN_TRIES; i++) await post(`/__remote/phone/unlock?k=${key}`, { pin: "0000" });
    // Locked for a while, even with the right PIN.
    expect((await post(`/__remote/phone/unlock?k=${key}`, { pin: "4321" })).status).toBe(429);
    await a.close();
  });

  it("disconnects phones when a new link is made", async () => {
    await post("/__remote/settings", { enabled: true });
    const key = await keyOf();
    if (!key) return;
    await post("/__remote/settings", { newLink: true });
    expect((await fetch(`${base}/remote?k=${key}`)).status).toBe(403);
  });
});
