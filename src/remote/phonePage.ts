// The phone remote page: one self-contained HTML file (no build step, nothing to download).
// Big buttons for a dim room, the current and next slide, and the service order to jump around.

import { rawMessage, translate, type ArgsFor, type Lang, type MessageKey } from "../i18n/core";

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Words the page's script needs at run time (messages, toasts), in the page's language. */
const SCRIPT_WORDS = [
  "phone.pinWhere",
  "phone.pinChanged",
  "phone.wrongPin",
  "phone.error",
  "phone.cantReach",
  "phone.pinLength",
  "phone.goneTitle",
  "phone.goneText",
  "phone.tooManyToast",
  "phone.openAppToast",
  "phone.cantReachWifi",
  "phone.connected",
  "phone.notOpen",
  "phone.service",
  "phone.nothingYet",
  "phone.nextLabel",
  "phone.reconnecting",
  "phone.musicPlay",
  "phone.musicPause",
] as const satisfies readonly MessageKey[];

/** The phone page in a language (the operator's; on the dev server, the phone's own). */
export function phonePage(linkOk: boolean, lang: Lang = "en"): string {
  const w = <K extends MessageKey>(key: K, ...args: ArgsFor<K>) => escapeHtml(translate(lang, key, ...args));
  const words = Object.fromEntries(SCRIPT_WORDS.map((k) => [k.slice("phone.".length), translate(lang, k)]));
  // Safe inside <script>: no "<" can close the tag early.
  const script = JSON.stringify({ lang, words, wait: rawMessage(lang, "phone.tooManyWait") }).replace(/</g, "\\u003c");
  const gone = `<div class="gone"><h1>${w("phone.goneTitle")}</h1><p>${w("phone.goneText")}</p></div>`;
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">
<meta name="theme-color" content="#0f1311">
<meta name="robots" content="noindex">
<title>${w("phone.title")}</title>
<style>
  :root {
    --bg: #0f1311; --surface: #192019; --surface-2: #232b26; --line: #2f3933;
    --ink: #eef3f0; --ink-2: #a8b4ad; --ink-3: #75817a;
    --accent: #4fb38c; --accent-ink: #06140e; --live: #ef5a5f; --freeze: #6cb6f0;
  }
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body { margin: 0; height: 100%; background: var(--bg); color: var(--ink);
    font: 16px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; }
  body { display: flex; flex-direction: column; padding: max(12px, env(safe-area-inset-top)) 14px max(14px, env(safe-area-inset-bottom)); gap: 12px; }
  header { display: flex; align-items: center; gap: 8px; font-size: 14px; color: var(--ink-2); }
  header b { color: var(--ink); font-weight: 650; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dot { width: 9px; height: 9px; border-radius: 50%; background: var(--ink-3); flex: none; }
  .dot.on { background: var(--accent); box-shadow: 0 0 0 4px rgba(79,179,140,.18); }
  .count { margin-left: auto; font-variant-numeric: tabular-nums; flex: none; }
  .now { background: var(--surface); border: 1px solid var(--line); border-radius: 16px; padding: 14px 16px; min-height: 112px; }
  .now .item { font-size: 13px; color: var(--ink-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .now .label { font-size: 21px; font-weight: 700; margin-top: 2px; }
  .now .text { color: var(--ink-2); margin-top: 6px; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .next { font-size: 14px; color: var(--ink-3); padding: 0 4px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: -4px; }
  .next b { color: var(--ink-2); font-weight: 600; }
  .badge { display: none; margin-left: 8px; font-size: 12px; font-weight: 700; padding: 2px 8px; border-radius: 99px; vertical-align: 3px; }
  .badge.show { display: inline-block; }
  .badge.black { background: var(--live); color: #fff; }
  .badge.freeze { background: var(--freeze); color: #04121f; }
  button { font: inherit; color: inherit; border: 1px solid var(--line); background: var(--surface-2); border-radius: 14px;
    touch-action: manipulation; user-select: none; -webkit-user-select: none; cursor: pointer; }
  button:active { transform: scale(.98); filter: brightness(1.15); }
  button:disabled { opacity: .4; }
  .big { display: grid; grid-template-columns: 2fr 3fr; gap: 10px; flex: 1; min-height: 180px; max-height: 340px; }
  .big button { font-size: 22px; font-weight: 700; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; }
  .big .go { background: var(--accent); color: var(--accent-ink); border-color: transparent; font-size: 26px; }
  .big svg { width: 34px; height: 34px; }
  .row { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .music { font-weight: 700; }
  .music[aria-pressed="true"] { border-color: var(--accent); color: var(--accent); }
  .music, .row button, .toggles button { height: 56px; font-size: 16px; font-weight: 600; }
  .toggles { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 10px; }
  .toggles button[aria-pressed="true"].black { background: var(--live); color: #fff; border-color: transparent; }
  .toggles button[aria-pressed="true"].logo { background: var(--ink); color: var(--bg); border-color: transparent; }
  .toggles button[aria-pressed="true"].freeze { background: var(--freeze); color: #04121f; border-color: transparent; }
  .order-btn { height: 48px; background: transparent; color: var(--ink-2); font-size: 15px; }
  .sheet { position: fixed; inset: 0; background: rgba(0,0,0,.55); display: none; align-items: flex-end; z-index: 5; }
  .sheet.open { display: flex; }
  .sheet .panel { width: 100%; max-height: 75vh; overflow: auto; background: var(--surface); border-radius: 20px 20px 0 0;
    padding: 8px 10px max(16px, env(safe-area-inset-bottom)); border-top: 1px solid var(--line); }
  .sheet h2 { font-size: 15px; color: var(--ink-2); margin: 10px 8px; font-weight: 600; }
  .sheet ol { list-style: none; margin: 0; padding: 0; }
  .sheet li button { width: 100%; text-align: left; border: 0; background: transparent; padding: 14px 12px; border-radius: 10px; font-size: 17px; display: flex; gap: 12px; }
  .sheet li button span { color: var(--ink-3); font-variant-numeric: tabular-nums; min-width: 1.5em; text-align: right; }
  .sheet li button.current { background: var(--surface-2); color: var(--accent); font-weight: 700; }
  .toast { position: fixed; left: 14px; right: 14px; bottom: max(16px, env(safe-area-inset-bottom)); background: var(--ink); color: var(--bg);
    padding: 12px 14px; border-radius: 12px; font-weight: 600; opacity: 0; transform: translateY(10px); transition: .2s; pointer-events: none; z-index: 9; }
  .toast.show { opacity: 1; transform: none; }
  .gone { margin: auto; text-align: center; max-width: 300px; }
  .gone h1 { font-size: 22px; margin: 0 0 8px; }
  .gone p { color: var(--ink-2); margin: 0; }
  [hidden] { display: none !important; }
  main { display: flex; flex-direction: column; gap: 12px; flex: 1; }
  .lock { margin: auto 0; display: flex; flex-direction: column; align-items: center; gap: 14px; text-align: center; }
  .lock h1 { font-size: 24px; margin: 0; }
  .lock p { color: var(--ink-2); margin: 0; max-width: 300px; min-height: 2.7em; }
  .lock p.err { color: #ffb4b6; }
  .dots { display: flex; gap: 12px; height: 18px; margin: 4px 0 6px; }
  .dots span { width: 16px; height: 16px; border-radius: 50%; border: 2px solid var(--ink-3); }
  .dots span.on { background: var(--accent); border-color: var(--accent); }
  .pad { display: grid; grid-template-columns: repeat(3, 76px); gap: 12px; }
  .pad button { height: 64px; font-size: 26px; font-weight: 600; border-radius: 50%; width: 76px; }
  .pad button.ok { background: var(--accent); color: var(--accent-ink); border-color: transparent; font-size: 18px; font-weight: 700; }
  .pad button.del { font-size: 18px; color: var(--ink-2); background: transparent; }
</style>
</head>
<body>
${
  linkOk
    ? `
<section class="lock" id="lock" hidden>
  <h1>${w("phone.enterPin")}</h1>
  <p id="lock-msg">${w("phone.pinWhere")}</p>
  <div class="dots" id="dots" aria-hidden="true"></div>
  <div class="pad" id="pad">
    <button data-d="1">1</button><button data-d="2">2</button><button data-d="3">3</button>
    <button data-d="4">4</button><button data-d="5">5</button><button data-d="6">6</button>
    <button data-d="7">7</button><button data-d="8">8</button><button data-d="9">9</button>
    <button class="del" id="del" aria-label="${w("phone.delete")}">${w("phone.delete")}</button><button data-d="0">0</button><button class="ok" id="ok">${w("common.ok")}</button>
  </div>
</section>
<main id="remote" hidden>
<header><span class="dot" id="dot"></span><b id="title">${w("phone.connecting")}</b><span class="count" id="count"></span></header>
<section class="now" aria-live="polite">
  <div class="item" id="item"></div>
  <div class="label"><span id="label">${w("phone.waiting")}</span><span class="badge black" id="b-black">${w("phone.black")}</span><span class="badge freeze" id="b-freeze">${w("phone.frozen")}</span></div>
  <div class="text" id="text">${w("phone.openApp")}</div>
</section>
<div class="next" id="next"></div>
<div class="big">
  <button data-a="prev" aria-label="${w("phone.prevSlide")}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>${w("phone.back")}</button>
  <button data-a="next" class="go" aria-label="${w("phone.nextSlide")}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>${w("phone.next")}</button>
</div>
<button data-a="music" class="music" id="music" aria-pressed="false" hidden>${w("phone.musicPlay")}</button>
<div class="row">
  <button data-a="prevItem">${w("phone.prevSong")}</button>
  <button data-a="nextItem">${w("phone.nextSong")}</button>
</div>
<div class="toggles">
  <button data-a="black" class="black" aria-pressed="false">${w("phone.black")}</button>
  <button data-a="logo" class="logo" aria-pressed="false">${w("phone.logo")}</button>
  <button data-a="freeze" class="freeze" aria-pressed="false">${w("phone.freeze")}</button>
</div>
<button class="order-btn" id="open-order">${w("phone.order")}</button>
</main>
<div class="sheet" id="sheet"><div class="panel"><h2>${w("phone.tapJump")}</h2><ol id="order"></ol></div></div>
<div class="toast" id="toast"></div>
<script>
(function () {
  var L = ${script}, W = L.words;
  var plural = (function () {
    try { var r = new Intl.PluralRules(L.lang); return function (n) { return r.select(n); }; }
    catch (e) { return function (n) { return n === 1 ? "one" : "other"; }; }
  })();
  var num = function (n) { try { return n.toLocaleString(L.lang); } catch (e) { return String(n); } };
  var key = new URLSearchParams(location.search).get("k") || "";
  var q = "?k=" + encodeURIComponent(key);
  var $ = function (id) { return document.getElementById(id); };
  var state = null, operator = false, toastTimer, es = null, pin = "", entry = "", retry;
  var saved = "wf-pin:" + key;
  try { pin = localStorage.getItem(saved) || ""; } catch (e) {}
  function qp() { return q + "&p=" + encodeURIComponent(pin); }
  function remember(p) { pin = p; try { if (p) localStorage.setItem(saved, p); else localStorage.removeItem(saved); } catch (e) {} }

  // ---- PIN ----
  function dots() {
    var d = $("dots"); d.innerHTML = "";
    for (var i = 0; i < Math.max(4, entry.length); i++) { var s = document.createElement("span"); if (i < entry.length) s.className = "on"; d.appendChild(s); }
  }
  function showLock(msg, isError) {
    if (es) { es.close(); es = null; }
    clearTimeout(retry);
    $("remote").hidden = true; $("sheet").classList.remove("open"); $("lock").hidden = false;
    $("lock-msg").textContent = msg || W.pinWhere;
    $("lock-msg").className = isError ? "err" : "";
    entry = ""; dots();
  }
  function showRemote() { $("lock").hidden = true; $("remote").hidden = false; }
  function pinChanged() { remember(""); showLock(W.pinChanged, true); }
  function waitMessage(r) {
    return r.json().catch(function () { return {}; }).then(function (b) {
      var n = b.retryIn || 30;
      showLock((L.wait[plural(n)] || L.wait.other).replace("{count}", num(n)), true);
    });
  }
  function unlock(p) {
    fetch("/__remote/phone/unlock" + q, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin: p }) })
      .then(function (r) {
        if (r.ok) { remember(p); showRemote(); connect(); }
        else if (r.status === 401) { var typed = p === entry; remember(""); showLock(typed ? W.wrongPin : "", typed); }
        else if (r.status === 429) waitMessage(r);
        else if (r.status === 403) gone();
        else showLock(W.error, true);
      })
      .catch(function () { showLock(W.cantReach, true); });
  }
  document.querySelectorAll("[data-d]").forEach(function (b) {
    b.addEventListener("click", function () {
      if (navigator.vibrate) navigator.vibrate(8);
      if (entry.length < 8) { entry += b.getAttribute("data-d"); dots(); }
    });
  });
  $("del").onclick = function () { entry = entry.slice(0, -1); dots(); };
  $("ok").onclick = function () { if (entry.length >= 4) unlock(entry); else { $("lock-msg").textContent = W.pinLength; $("lock-msg").className = "err"; } };

  function toast(msg) {
    var t = $("toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2600);
  }
  function gone() {
    document.body.innerHTML = "";
    var d = document.createElement("div"), h = document.createElement("h1"), p = document.createElement("p");
    d.className = "gone"; h.textContent = W.goneTitle; p.textContent = W.goneText;
    d.appendChild(h); d.appendChild(p); document.body.appendChild(d);
  }
  function send(cmd) {
    if (navigator.vibrate) navigator.vibrate(12);
    fetch("/__remote/phone/command" + qp(), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cmd) })
      .then(function (r) {
        if (r.status === 403) gone();
        else if (r.status === 401) pinChanged();
        else if (r.status === 429) toast(W.tooManyToast);
        else if (r.status === 503) toast(W.openAppToast);
      })
      .catch(function () { toast(W.cantReachWifi); });
  }
  function render() {
    $("dot").className = "dot" + (operator ? " on" : "");
    if (!operator || !state) {
      $("title").textContent = operator ? W.connected : W.notOpen;
      return;
    }
    $("title").textContent = state.playlist || W.service;
    $("count").textContent = state.total ? num(state.index + 1) + " / " + num(state.total) : "";
    $("item").textContent = state.current ? state.current.item : "";
    $("label").textContent = state.current ? state.current.label : W.nothingYet;
    $("text").textContent = state.current ? state.current.text : "";
    $("next").innerHTML = "";
    if (state.next) {
      var b = document.createElement("b"); b.textContent = W.nextLabel + " ";
      $("next").appendChild(b);
      $("next").appendChild(document.createTextNode(state.next.label + (state.next.text ? ", " + state.next.text : "")));
    }
    $("b-black").classList.toggle("show", state.screen === "black");
    $("b-freeze").classList.toggle("show", !!state.frozen);
    document.querySelector('[data-a="black"]').setAttribute("aria-pressed", String(state.screen === "black"));
    document.querySelector('[data-a="logo"]').setAttribute("aria-pressed", String(state.screen === "logo"));
    document.querySelector('[data-a="freeze"]').setAttribute("aria-pressed", String(!!state.frozen));
    $("music").hidden = !state.music;
    if (state.music) {
      $("music").textContent = state.music.playing ? W.musicPause : W.musicPlay;
      $("music").setAttribute("aria-pressed", String(state.music.playing));
    }
    var list = $("order"); list.innerHTML = "";
    var currentItem = -1;
    state.items.forEach(function (it, i) { if (it.start <= state.index) currentItem = i; });
    state.items.forEach(function (it, i) {
      var li = document.createElement("li"), btn = document.createElement("button"), n = document.createElement("span");
      n.textContent = num(i + 1); btn.appendChild(n); btn.appendChild(document.createTextNode(it.title));
      if (i === currentItem) btn.className = "current";
      btn.onclick = function () { send({ action: "goto", index: it.start }); $("sheet").classList.remove("open"); };
      li.appendChild(btn); list.appendChild(li);
    });
  }

  document.querySelectorAll("[data-a]").forEach(function (btn) {
    btn.addEventListener("click", function () { send({ action: btn.getAttribute("data-a") }); });
  });
  $("open-order").onclick = function () { $("sheet").classList.add("open"); };
  $("sheet").onclick = function (e) { if (e.target === $("sheet")) $("sheet").classList.remove("open"); };

  function connect() {
    if (es) es.close();
    es = new EventSource("/__remote/phone/events" + qp());
    es.addEventListener("state", function (e) { state = JSON.parse(e.data); render(); });
    es.addEventListener("operator", function (e) { operator = e.data === "true"; render(); });
    es.addEventListener("closed", function () { es.close(); gone(); });
    es.addEventListener("pin", function () { pinChanged(); });
    es.onerror = function () {
      operator = false; render();
      $("title").textContent = W.reconnecting;
      if (es && es.readyState === 2) {
        // Closed for good: the link expired, the PIN changed, or the computer went away. Check which.
        var probe = new AbortController();
        fetch("/__remote/phone/events" + qp(), { signal: probe.signal }).then(function (r) {
          probe.abort();
          if (r.status === 403) gone();
          else if (r.status === 401) pinChanged();
          else retry = setTimeout(connect, r.status === 429 ? 10000 : 2000);
        }).catch(function () { retry = setTimeout(connect, 3000); });
      }
    };
  }
  if (pin) { showRemote(); unlock(pin); } else showLock();
})();
</script>`
    : gone
}
</body>
</html>`;
}
