// The phone remote page: one self-contained HTML file (no build step, nothing to download).
// Big buttons for a dim room, the current and next slide, and the service order to jump around.

export function phonePage(linkOk: boolean): string {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">
<meta name="theme-color" content="#0f1311">
<meta name="robots" content="noindex">
<title>WorshipFree remote</title>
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
  .row button, .toggles button { height: 56px; font-size: 16px; font-weight: 600; }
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
</style>
</head>
<body>
${
  linkOk
    ? `
<header><span class="dot" id="dot"></span><b id="title">Connecting…</b><span class="count" id="count"></span></header>
<section class="now" aria-live="polite">
  <div class="item" id="item"></div>
  <div class="label"><span id="label">Waiting for WorshipFree</span><span class="badge black" id="b-black">Black</span><span class="badge freeze" id="b-freeze">Frozen</span></div>
  <div class="text" id="text">Open WorshipFree on the computer.</div>
</section>
<div class="next" id="next"></div>
<div class="big">
  <button data-a="prev" aria-label="Previous slide"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>Back</button>
  <button data-a="next" class="go" aria-label="Next slide"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18l6-6-6-6"/></svg>Next</button>
</div>
<div class="row">
  <button data-a="prevItem">Previous song</button>
  <button data-a="nextItem">Next song</button>
</div>
<div class="toggles">
  <button data-a="black" class="black" aria-pressed="false">Black</button>
  <button data-a="logo" class="logo" aria-pressed="false">Logo</button>
  <button data-a="freeze" class="freeze" aria-pressed="false">Freeze</button>
</div>
<button class="order-btn" id="open-order">Service order</button>
<div class="sheet" id="sheet"><div class="panel"><h2>Tap to jump to it</h2><ol id="order"></ol></div></div>
<div class="toast" id="toast"></div>
<script>
(function () {
  var q = "?k=" + encodeURIComponent(new URLSearchParams(location.search).get("k") || "");
  var $ = function (id) { return document.getElementById(id); };
  var state = null, operator = false, toastTimer;

  function toast(msg) {
    var t = $("toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2600);
  }
  function gone() {
    document.body.innerHTML = '<div class="gone"><h1>This link has stopped working</h1><p>The remote was turned off or a new link was made. Scan the QR code on the computer again.</p></div>';
  }
  function send(cmd) {
    if (navigator.vibrate) navigator.vibrate(12);
    fetch("/__remote/phone/command" + q, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cmd) })
      .then(function (r) {
        if (r.status === 403) gone();
        else if (r.status === 503) toast("Open WorshipFree on the computer");
      })
      .catch(function () { toast("Can't reach the computer. Check the Wi-Fi."); });
  }
  function render() {
    $("dot").className = "dot" + (operator ? " on" : "");
    if (!operator || !state) {
      $("title").textContent = operator ? "Connected" : "WorshipFree is not open on the computer";
      return;
    }
    $("title").textContent = state.playlist || "Service";
    $("count").textContent = state.total ? (state.index + 1) + " / " + state.total : "";
    $("item").textContent = state.current ? state.current.item : "";
    $("label").textContent = state.current ? state.current.label : "Nothing in the service yet";
    $("text").textContent = state.current ? state.current.text : "";
    $("next").innerHTML = "";
    if (state.next) {
      var b = document.createElement("b"); b.textContent = "Next: ";
      $("next").appendChild(b);
      $("next").appendChild(document.createTextNode(state.next.label + (state.next.text ? ", " + state.next.text : "")));
    }
    $("b-black").classList.toggle("show", state.screen === "black");
    $("b-freeze").classList.toggle("show", !!state.frozen);
    document.querySelector('[data-a="black"]').setAttribute("aria-pressed", String(state.screen === "black"));
    document.querySelector('[data-a="logo"]').setAttribute("aria-pressed", String(state.screen === "logo"));
    document.querySelector('[data-a="freeze"]').setAttribute("aria-pressed", String(!!state.frozen));
    var list = $("order"); list.innerHTML = "";
    var currentItem = -1;
    state.items.forEach(function (it, i) { if (it.start <= state.index) currentItem = i; });
    state.items.forEach(function (it, i) {
      var li = document.createElement("li"), btn = document.createElement("button"), n = document.createElement("span");
      n.textContent = String(i + 1); btn.appendChild(n); btn.appendChild(document.createTextNode(it.title));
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
    var es = new EventSource("/__remote/phone/events" + q);
    es.addEventListener("state", function (e) { state = JSON.parse(e.data); render(); });
    es.addEventListener("operator", function (e) { operator = e.data === "true"; render(); });
    es.addEventListener("closed", function () { es.close(); gone(); });
    es.onerror = function () {
      operator = false; render();
      $("title").textContent = "Reconnecting…";
      if (es.readyState === 2) {
        // Closed for good: the link expired, or the computer went away. Check which.
        var probe = new AbortController();
        fetch("/__remote/phone/events" + q, { signal: probe.signal }).then(function (r) {
          probe.abort();
          if (r.status === 403) gone(); else setTimeout(connect, 2000);
        }).catch(function () { setTimeout(connect, 3000); });
      }
    };
  }
  connect();
})();
</script>`
    : `<div class="gone"><h1>This link has stopped working</h1><p>The remote was turned off or a new link was made. Scan the QR code on the computer again.</p></div>`
}
</body>
</html>`;
}
