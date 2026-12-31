// Phone remote for the desktop app: a small web server on the local network.
//
// Phones (same Wi-Fi) talk to it over HTTP; the operator window talks to it through Tauri
// commands and events. It does the same job as the dev-server version (src/remote/plugin.ts):
//   phone  GET  /remote?k=KEY                         the remote control page
//   phone  POST /__remote/phone/unlock?k=KEY          check the PIN typed on the phone
//   phone  GET  /__remote/phone/events?k=KEY&p=PIN    stream of what is on screen (server-sent events)
//   phone  POST /__remote/phone/command?k=KEY&p=PIN   a button press
//   window remote_pages / remote_state / remote_info / remote_settings / remote_pin  (Tauri commands)
//   window events "remote://command" (a button press) and "remote://phones" (phones connected)
// The server only listens while the remote is turned on. Phones need the secret key and the
// PIN; after a few wrong PINs they must wait before trying again.

use std::{
    collections::HashMap,
    convert::Infallible,
    net::IpAddr,
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};

use axum::{
    extract::{Query, State},
    http::{header, HeaderMap, StatusCode},
    response::{
        sse::{Event, KeepAlive, Sse},
        IntoResponse, Response,
    },
    routing::{get, post},
    Router,
};
use futures_util::stream;
use rand::{distr::Alphanumeric, Rng};
use serde::Serialize;
use serde_json::{json, Value};
use tauri::{AppHandle, Emitter};
use tokio::sync::{broadcast, oneshot};

/// Port tried first, so the link stays the same between services when possible.
const PREFERRED_PORT: u16 = 7420;
/// Buttons on the phone (plus "goto"). Anything else is refused.
const ACTIONS: [&str; 8] = ["next", "prev", "nextItem", "prevItem", "black", "logo", "freeze", "music"];
/// Wrong PINs allowed before phones must wait, and how long they wait.
const PIN_TRIES: u32 = 5;
const PIN_LOCK: Duration = Duration::from_secs(30);
const CSP: &str = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src 'self' data:";

#[derive(Clone)]
enum PhoneMsg {
    State(String),
    /// The remote was turned off or a new link was made.
    Closed,
    /// The PIN was changed: phones must enter the new one.
    Pin,
}

enum PinCheck {
    Ok,
    Wrong,
    /// Too many wrong PINs; seconds until phones may try again.
    Locked(u64),
}

struct Inner {
    key: String,
    /// Some while the server is running.
    port: Option<u16>,
    shutdown: Option<oneshot::Sender<()>>,
    /// Latest state from the operator window, as JSON.
    state: String,
    page_ok: String,
    page_gone: String,
    phones: usize,
    pin: String,
    wrong_pins: u32,
    locked_until: Option<Instant>,
}

#[derive(Clone)]
pub struct Remote {
    inner: Arc<Mutex<Inner>>,
    tx: broadcast::Sender<PhoneMsg>,
    app: AppHandle,
}

fn new_key() -> String {
    rand::rng().sample_iter(&Alphanumeric).take(16).map(char::from).collect()
}

fn constant_eq(a: &[u8], b: &[u8]) -> bool {
    a.len() == b.len() && a.iter().zip(b).fold(0u8, |acc, (x, y)| acc | (x ^ y)) == 0
}

/// This computer's IPv4 addresses on the local network, most likely Wi-Fi/Ethernet first.
fn lan_addresses() -> Vec<String> {
    let mut found: Vec<String> = if_addrs::get_if_addrs()
        .unwrap_or_default()
        .into_iter()
        .filter(|i| !i.is_loopback())
        .filter_map(|i| match i.ip() {
            IpAddr::V4(v4) if !v4.is_link_local() && !v4.is_loopback() => Some(v4.to_string()),
            _ => None,
        })
        .collect();
    let rank = |ip: &String| {
        if ip.starts_with("192.168.") {
            0
        } else if ip.starts_with("10.") {
            1
        } else {
            2
        }
    };
    found.sort_by_key(rank);
    found.dedup();
    found
}

/// A POST from a web page must come from a page on this server (not another website).
fn same_origin(headers: &HeaderMap) -> bool {
    let Some(origin) = headers.get(header::ORIGIN).and_then(|v| v.to_str().ok()) else {
        return true;
    };
    let host = headers.get(header::HOST).and_then(|v| v.to_str().ok()).unwrap_or("");
    origin.split("://").nth(1).is_some_and(|o| o == host)
}

/// The command to pass to the operator window, if it is one of the phone's buttons.
fn checked_command(value: &Value) -> Option<Value> {
    match value.get("action")?.as_str()? {
        "goto" => {
            let index = value.get("index")?.as_u64().filter(|i| *i < 100_000)?;
            Some(json!({ "action": "goto", "index": index }))
        }
        action if ACTIONS.contains(&action) => Some(json!({ "action": action })),
        _ => None,
    }
}

impl Remote {
    pub fn new(app: AppHandle) -> Self {
        let (tx, _) = broadcast::channel(64);
        Self {
            inner: Arc::new(Mutex::new(Inner {
                key: new_key(),
                port: None,
                shutdown: None,
                state: "null".into(),
                page_ok: String::new(),
                page_gone: String::new(),
                phones: 0,
                pin: "1111".into(),
                wrong_pins: 0,
                locked_until: None,
            })),
            tx,
            app,
        }
    }

    fn key_ok(&self, given: Option<&String>) -> bool {
        let inner = self.inner.lock().unwrap();
        inner.port.is_some() && given.is_some_and(|g| constant_eq(g.as_bytes(), inner.key.as_bytes()))
    }

    fn check_pin(&self, given: Option<&str>) -> PinCheck {
        let mut inner = self.inner.lock().unwrap();
        if let Some(until) = inner.locked_until {
            let now = Instant::now();
            if now < until {
                return PinCheck::Locked((until - now).as_secs() + 1);
            }
            inner.locked_until = None;
        }
        if given.is_some_and(|g| constant_eq(g.as_bytes(), inner.pin.as_bytes())) {
            inner.wrong_pins = 0;
            return PinCheck::Ok;
        }
        inner.wrong_pins += 1;
        if inner.wrong_pins >= PIN_TRIES {
            inner.wrong_pins = 0;
            inner.locked_until = Some(Instant::now() + PIN_LOCK);
        }
        PinCheck::Wrong
    }

    fn phones_changed(&self, delta: isize) {
        let n = {
            let mut inner = self.inner.lock().unwrap();
            inner.phones = (inner.phones as isize + delta).max(0) as usize;
            inner.phones
        };
        let _ = self.app.emit("remote://phones", n);
    }

    fn drop_phones(&self) {
        let _ = self.tx.send(PhoneMsg::Closed);
    }

    async fn start(&self) -> std::io::Result<()> {
        if self.inner.lock().unwrap().port.is_some() {
            return Ok(());
        }
        let listener = match tokio::net::TcpListener::bind(("0.0.0.0", PREFERRED_PORT)).await {
            Ok(l) => l,
            Err(_) => tokio::net::TcpListener::bind(("0.0.0.0", 0)).await?,
        };
        let port = listener.local_addr()?.port();
        let (stop_tx, stop_rx) = oneshot::channel::<()>();
        {
            let mut inner = self.inner.lock().unwrap();
            inner.port = Some(port);
            inner.shutdown = Some(stop_tx);
        }
        let router = Router::new()
            .route("/remote", get(page))
            .route("/__remote/phone/unlock", post(unlock))
            .route("/__remote/phone/events", get(events))
            .route("/__remote/phone/command", post(command))
            .with_state(self.clone());
        tauri::async_runtime::spawn(async move {
            let _ = axum::serve(listener, router)
                .with_graceful_shutdown(async {
                    let _ = stop_rx.await;
                })
                .await;
        });
        Ok(())
    }

    fn stop(&self) {
        let stop = {
            let mut inner = self.inner.lock().unwrap();
            inner.port = None;
            inner.shutdown.take()
        };
        self.drop_phones();
        if let Some(stop) = stop {
            let _ = stop.send(());
        }
    }
}

/// Counts a phone as connected for as long as its event stream is open.
struct PhoneGuard(Remote);

impl Drop for PhoneGuard {
    fn drop(&mut self) {
        self.0.phones_changed(-1);
    }
}

type Params = Query<HashMap<String, String>>;

fn pin_refused(check: PinCheck) -> Option<Response> {
    match check {
        PinCheck::Ok => None,
        PinCheck::Wrong => Some((StatusCode::UNAUTHORIZED, [(header::CONTENT_TYPE, "application/json")], "{\"error\":\"wrong pin\"}").into_response()),
        PinCheck::Locked(secs) => Some(
            (
                StatusCode::TOO_MANY_REQUESTS,
                [(header::CONTENT_TYPE, "application/json")],
                format!("{{\"error\":\"too many tries\",\"retryIn\":{secs}}}"),
            )
                .into_response(),
        ),
    }
}

async fn unlock(State(remote): State<Remote>, Query(q): Params, headers: HeaderMap, body: String) -> Response {
    if !same_origin(&headers) {
        return (StatusCode::FORBIDDEN, "wrong origin").into_response();
    }
    if !remote.key_ok(q.get("k")) {
        return (StatusCode::FORBIDDEN, "link expired").into_response();
    }
    let given = serde_json::from_str::<Value>(&body).ok().and_then(|v| v.get("pin")?.as_str().map(String::from));
    match pin_refused(remote.check_pin(given.as_deref())) {
        Some(refused) => refused,
        None => ([(header::CONTENT_TYPE, "application/json")], "{\"ok\":true}").into_response(),
    }
}

async fn page(State(remote): State<Remote>, Query(q): Params) -> Response {
    let ok = remote.key_ok(q.get("k"));
    let body = {
        let inner = remote.inner.lock().unwrap();
        if ok { inner.page_ok.clone() } else { inner.page_gone.clone() }
    };
    (
        if ok { StatusCode::OK } else { StatusCode::FORBIDDEN },
        [
            (header::CONTENT_TYPE, "text/html; charset=utf-8"),
            (header::CACHE_CONTROL, "no-store"),
            (header::REFERRER_POLICY, "no-referrer"),
            (header::CONTENT_SECURITY_POLICY, CSP),
        ],
        body,
    )
        .into_response()
}

async fn events(State(remote): State<Remote>, Query(q): Params) -> Response {
    if !remote.key_ok(q.get("k")) {
        return (StatusCode::FORBIDDEN, "link expired").into_response();
    }
    if let Some(refused) = pin_refused(remote.check_pin(q.get("p").map(String::as_str))) {
        return refused;
    }
    let rx = remote.tx.subscribe();
    let state = remote.inner.lock().unwrap().state.clone();
    remote.phones_changed(1);
    let guard = PhoneGuard(remote.clone());
    let first = vec![
        Event::default().event("state").data(state),
        Event::default().event("operator").data("true"),
    ]
    .into_iter();

    let events = stream::unfold((rx, guard, first, false), |(mut rx, guard, mut first, done)| async move {
        if done {
            return None;
        }
        if let Some(event) = first.next() {
            return Some((Ok::<_, Infallible>(event), (rx, guard, first, false)));
        }
        loop {
            match rx.recv().await {
                Ok(PhoneMsg::State(s)) => {
                    return Some((Ok(Event::default().event("state").data(s)), (rx, guard, first, false)))
                }
                Ok(PhoneMsg::Closed) => {
                    return Some((Ok(Event::default().event("closed").data("{}")), (rx, guard, first, true)))
                }
                Ok(PhoneMsg::Pin) => {
                    return Some((Ok(Event::default().event("pin").data("{}")), (rx, guard, first, true)))
                }
                Err(broadcast::error::RecvError::Lagged(_)) => continue,
                Err(broadcast::error::RecvError::Closed) => return None,
            }
        }
    });
    Sse::new(events).keep_alive(KeepAlive::default()).into_response()
}

async fn command(State(remote): State<Remote>, Query(q): Params, headers: HeaderMap, body: String) -> Response {
    if !same_origin(&headers) {
        return (StatusCode::FORBIDDEN, "wrong origin").into_response();
    }
    if !remote.key_ok(q.get("k")) {
        return (StatusCode::FORBIDDEN, "link expired").into_response();
    }
    if let Some(refused) = pin_refused(remote.check_pin(q.get("p").map(String::as_str))) {
        return refused;
    }
    let Some(cmd) = serde_json::from_str::<Value>(&body).ok().as_ref().and_then(checked_command) else {
        return (StatusCode::BAD_REQUEST, "unknown command").into_response();
    };
    let _ = remote.app.emit("remote://command", cmd);
    ([(header::CONTENT_TYPE, "application/json")], "{\"ok\":true}").into_response()
}

// ---- Commands for the operator window ----

#[derive(Serialize)]
pub struct RemoteInfo {
    enabled: bool,
    urls: Vec<String>,
    phones: usize,
}

/// The phone page (made by the web app, so there is one copy of it), ok and "link expired".
#[tauri::command]
pub fn remote_pages(remote: tauri::State<'_, Remote>, ok: String, gone: String) {
    let mut inner = remote.inner.lock().unwrap();
    inner.page_ok = ok;
    inner.page_gone = gone;
}

/// What is on screen now, for the phones.
#[tauri::command]
pub fn remote_state(remote: tauri::State<'_, Remote>, state: String) {
    remote.inner.lock().unwrap().state = state.clone();
    let _ = remote.tx.send(PhoneMsg::State(state));
}

/// The PIN phones must enter (4 to 8 digits). Changing it disconnects phones.
#[tauri::command]
pub fn remote_pin(remote: tauri::State<'_, Remote>, pin: String) -> Result<(), String> {
    if !(4..=8).contains(&pin.len()) || !pin.chars().all(|c| c.is_ascii_digit()) {
        return Err("The PIN must be 4 to 8 digits.".into());
    }
    let changed = {
        let mut inner = remote.inner.lock().unwrap();
        let changed = inner.pin != pin;
        inner.pin = pin;
        changed
    };
    if changed {
        let _ = remote.tx.send(PhoneMsg::Pin);
    }
    Ok(())
}

#[tauri::command]
pub fn remote_info(remote: tauri::State<'_, Remote>) -> RemoteInfo {
    let inner = remote.inner.lock().unwrap();
    let urls = match inner.port {
        Some(port) => lan_addresses()
            .into_iter()
            .map(|ip| format!("http://{ip}:{port}/remote?k={}", inner.key))
            .collect(),
        None => Vec::new(),
    };
    RemoteInfo { enabled: inner.port.is_some(), urls, phones: inner.phones }
}

/// Turn the remote on or off, or make a new link (which disconnects phones).
#[tauri::command]
pub async fn remote_settings(
    remote: tauri::State<'_, Remote>,
    enabled: Option<bool>,
    new_link: Option<bool>,
) -> Result<(), String> {
    let remote = remote.inner().clone();
    if new_link == Some(true) {
        remote.inner.lock().unwrap().key = new_key();
        remote.drop_phones();
    }
    match enabled {
        Some(true) => remote.start().await.map_err(|e| format!("Could not start the phone remote: {e}"))?,
        Some(false) => remote.stop(),
        None => {}
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn accepts_only_the_phone_buttons() {
        assert_eq!(checked_command(&json!({"action": "next"})), Some(json!({"action": "next"})));
        assert_eq!(checked_command(&json!({"action": "music"})), Some(json!({"action": "music"})));
        assert_eq!(checked_command(&json!({"action": "goto", "index": 3})), Some(json!({"action": "goto", "index": 3})));
        assert_eq!(checked_command(&json!({"action": "goto", "index": -1})), None);
        assert_eq!(checked_command(&json!({"action": "stop"})), None);
        assert_eq!(checked_command(&json!("next")), None);
    }

    #[test]
    fn checks_the_origin() {
        let mut h = HeaderMap::new();
        h.insert(header::HOST, "192.168.0.5:7420".parse().unwrap());
        assert!(same_origin(&h));
        h.insert(header::ORIGIN, "http://192.168.0.5:7420".parse().unwrap());
        assert!(same_origin(&h));
        h.insert(header::ORIGIN, "https://example.com".parse().unwrap());
        assert!(!same_origin(&h));
    }

    #[test]
    fn compares_keys() {
        assert!(constant_eq(b"abc", b"abc"));
        assert!(!constant_eq(b"abc", b"abd"));
        assert!(!constant_eq(b"abc", b"ab"));
    }
}
