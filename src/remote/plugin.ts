// Phone remote server, added to the local web server that runs WorshipFree (Vite dev/preview).
//
// The operator app (on this computer) and phones (on the same Wi-Fi) talk through it:
//   operator  GET  /__remote/info        link, QR code, phones connected      (this computer only)
//   operator  GET  /__remote/commands    stream of button presses from phones (this computer only)
//   operator  POST /__remote/state       what is on screen, passed to phones  (this computer only)
//   operator  POST /__remote/claim       "I'm the window in use": phones follow it (this computer only)
//   operator  POST /__remote/settings    turn the remote on/off, make a new link (this computer only)
//   phone     GET  /remote?k=KEY         the remote control page
//   phone     GET  /__remote/phone/events?k=KEY   stream of what is on screen
//   phone     POST /__remote/phone/command?k=KEY  a button press
// Phones need the secret key from the QR code, and only while the remote is turned on.

import { randomBytes, timingSafeEqual } from "node:crypto";
import type { IncomingMessage, ServerResponse } from "node:http";
import { networkInterfaces } from "node:os";
import QRCode from "qrcode";
import type { Plugin } from "vite";
import { isRemoteCommand } from "../lib/remote";
import { phonePage } from "./phonePage";

type Next = (err?: unknown) => void;

const newKey = () => randomBytes(12).toString("base64url");

/** This computer's addresses on the local network, most likely Wi-Fi/Ethernet first. */
export function lanAddresses(): string[] {
  const found: string[] = [];
  for (const list of Object.values(networkInterfaces())) {
    for (const a of list ?? []) {
      if (a.family === "IPv4" && !a.internal && !a.address.startsWith("169.254.")) found.push(a.address);
    }
  }
  const rank = (ip: string) => (ip.startsWith("192.168.") ? 0 : ip.startsWith("10.") ? 1 : 2);
  return found.sort((a, b) => rank(a) - rank(b));
}

function isLocal(req: IncomingMessage): boolean {
  const ip = req.socket.remoteAddress ?? "";
  return ip === "127.0.0.1" || ip === "::1" || ip === "::ffff:127.0.0.1";
}

const LOOPBACK = ["localhost", "127.0.0.1", "[::1]"];

/** Host header is localhost (with this server's port). */
function loopbackHost(req: IncomingMessage): boolean {
  const port = req.socket.localPort;
  return LOOPBACK.some((h) => req.headers.host === `${h}:${port}`);
}

/** Host header is one of this computer's own names or network addresses (with this server's port). */
export function knownHost(req: IncomingMessage): boolean {
  const port = req.socket.localPort;
  return [...LOOPBACK, ...lanAddresses()].some((h) => req.headers.host === `${h}:${port}`);
}

/** True when the request has no Origin (not from a web page) or comes from a page on this server. */
export function sameOrigin(req: IncomingMessage): boolean {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === req.headers.host;
  } catch {
    return false;
  }
}

function readBody(req: IncomingMessage, limit: number): Promise<string> {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new Error("too large"));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(body));
}

function openStream(req: IncomingMessage, res: ServerResponse, clients: Set<ServerResponse>, onClose?: () => void) {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-store",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no",
  });
  res.write("retry: 2000\n\n");
  clients.add(res);
  req.on("close", () => {
    clients.delete(res);
    onClose?.();
  });
}

const send = (res: ServerResponse, event: string, data: string) => res.write(`event: ${event}\ndata: ${data}\n\n`);

export function remoteHub() {
  let key = newKey();
  let enabled = false;
  let state = "null";
  /** Open WorshipFree windows, by id. Only one (the "lead") is controlled by phones. */
  const operators = new Map<string, ServerResponse>();
  let lead: string | undefined;
  const phones = new Set<ServerResponse>();

  /** Make `id` the window phones control (or any open one), and tell the windows. */
  const setLead = (id: string | undefined) => {
    const next = id && operators.has(id) ? id : operators.keys().next().value;
    if (next === lead) return;
    lead = next;
    for (const [oid, o] of operators) send(o, "lead", String(oid === lead));
  };

  const keyOk = (url: URL) => {
    const given = Buffer.from(url.searchParams.get("k") ?? "");
    const expected = Buffer.from(key);
    return enabled && given.length === expected.length && timingSafeEqual(given, expected);
  };
  const tellOperators = () => {
    for (const o of operators.values()) send(o, "phones", String(phones.size));
  };
  const tellPhones = (event: string, data: string) => {
    for (const p of phones) send(p, event, data);
  };
  const dropPhones = () => {
    for (const p of phones) {
      send(p, "closed", "{}");
      p.end();
    }
    phones.clear();
    tellOperators();
  };

  // Keep streams open through routers and phones that sleep.
  const ping = setInterval(() => {
    for (const c of [...operators.values(), ...phones]) c.write(": ping\n\n");
  }, 20_000);
  ping.unref();

  async function handle(req: IncomingMessage, res: ServerResponse, next: Next) {
    const url = new URL(req.url ?? "/", "http://localhost");
    const path = url.pathname;
    if (path !== "/remote" && !path.startsWith("/__remote/")) return next();

    // Only answer to this computer's own names and addresses (stops DNS-rebinding tricks), and
    // only accept POSTs from this server's own pages (stops other websites pressing buttons).
    if (!knownHost(req)) return json(res, 403, { error: "unknown host" });
    if (req.method === "POST" && !sameOrigin(req)) return json(res, 403, { error: "wrong origin" });

    try {
      // ---- Phone ----
      if (path === "/remote" && req.method === "GET") {
        res.writeHead(keyOk(url) ? 200 : 403, {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
          "Referrer-Policy": "no-referrer",
          "Content-Security-Policy":
            "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:",
        });
        return res.end(phonePage(keyOk(url)));
      }
      if (path === "/__remote/phone/events" && req.method === "GET") {
        if (!keyOk(url)) return json(res, 403, { error: "link expired" });
        openStream(req, res, phones, tellOperators);
        send(res, "state", state);
        send(res, "operator", String(operators.size > 0));
        tellOperators();
        return;
      }
      if (path === "/__remote/phone/command" && req.method === "POST") {
        if (!keyOk(url)) return json(res, 403, { error: "link expired" });
        const command = JSON.parse(await readBody(req, 1024));
        if (!isRemoteCommand(command)) return json(res, 400, { error: "unknown command" });
        const target = lead && operators.get(lead);
        if (!target) return json(res, 503, { error: "WorshipFree is not open on the computer" });
        send(target, "command", JSON.stringify(command));
        return json(res, 200, { ok: true });
      }

      // ---- Operator (this computer only, addressed as localhost) ----
      if (!isLocal(req) || !loopbackHost(req)) return json(res, 403, { error: "only from this computer" });

      if (path === "/__remote/info" && req.method === "GET") {
        const port = req.socket.localPort;
        const urls = lanAddresses().map((ip) => `http://${ip}:${port}/remote?k=${key}`);
        const qr = await Promise.all(urls.map((u) => QRCode.toString(u, { type: "svg", margin: 1, errorCorrectionLevel: "M" })));
        return json(res, 200, { enabled, urls, qr, phones: phones.size });
      }
      const id = url.searchParams.get("id") ?? "";
      if (path === "/__remote/commands" && req.method === "GET") {
        if (!id) return json(res, 400, { error: "missing id" });
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-store",
          Connection: "keep-alive",
        });
        res.write("retry: 2000\n\n");
        operators.set(id, res);
        req.on("close", () => {
          if (operators.get(id) === res) operators.delete(id);
          if (lead === id) {
            lead = undefined;
            setLead(undefined);
          }
          tellPhones("operator", String(operators.size > 0));
        });
        send(res, "phones", String(phones.size));
        send(res, "lead", String(lead === id));
        if (!lead) setLead(id);
        tellPhones("operator", "true");
        return;
      }
      if (path === "/__remote/claim" && req.method === "POST") {
        setLead(id);
        return json(res, 200, { ok: true });
      }
      if (path === "/__remote/state" && req.method === "POST") {
        const body = await readBody(req, 512 * 1024);
        // Phones follow the lead window only.
        if (id && id === lead) {
          state = body;
          tellPhones("state", state);
        }
        return json(res, 200, { ok: true });
      }
      if (path === "/__remote/settings" && req.method === "POST") {
        const body = JSON.parse(await readBody(req, 1024)) as { enabled?: boolean; newLink?: boolean };
        if (typeof body.enabled === "boolean") {
          enabled = body.enabled;
          if (!enabled) dropPhones();
        }
        if (body.newLink) {
          key = newKey();
          dropPhones();
        }
        return json(res, 200, { ok: true });
      }
      return json(res, 404, { error: "not found" });
    } catch {
      if (!res.headersSent) json(res, 400, { error: "bad request" });
    }
  }

  /** Stop the keep-alive timer and close every stream (when the server shuts down). */
  const dispose = () => {
    clearInterval(ping);
    for (const c of [...operators.values(), ...phones]) c.end();
    operators.clear();
    phones.clear();
  };

  return { handle, dispose };
}

/** Vite plugin: adds the phone remote to the dev and preview servers. */
export function remotePlugin(): Plugin {
  const hub = remoteHub();
  // An unexpected error in the remote must never take the whole app server down.
  const use = (req: IncomingMessage, res: ServerResponse, next: Next) => {
    hub.handle(req, res, next).catch((err: unknown) => {
      console.error("[phone remote]", err);
      if (!res.headersSent) json(res, 500, { error: "remote error" });
      else res.end();
    });
  };
  return {
    name: "worshipfree-remote",
    configureServer(server) {
      server.middlewares.use(use);
      server.httpServer?.once("close", hub.dispose);
    },
    configurePreviewServer(server) {
      server.middlewares.use(use);
      server.httpServer?.once("close", hub.dispose);
    },
  };
}
