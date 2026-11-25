import { isTauri } from "./bridge";

const LABEL = "output";

/**
 * Open (or focus) the output window.
 * - In the desktop app: fullscreen on the second monitor if there is one, otherwise a normal window.
 * - In a plain browser (npm run dev): a popup window, handy for development.
 */
export async function openOutputWindow(): Promise<void> {
  if (!isTauri()) {
    window.open("/output.html", "worshipfree-output", "popup,width=960,height=540");
    return;
  }

  const { WebviewWindow } = await import("@tauri-apps/api/webviewWindow");
  const { availableMonitors, currentMonitor, PhysicalPosition } = await import("@tauri-apps/api/window");

  const existing = await WebviewWindow.getByLabel(LABEL);
  if (existing) {
    await existing.setFocus();
    return;
  }

  // The projector is any monitor other than the one the operator window is on.
  const [monitors, here] = await Promise.all([availableMonitors(), currentMonitor()]);
  const sameMonitor = (a: { position: { x: number; y: number } }, b: { position: { x: number; y: number } }) =>
    a.position.x === b.position.x && a.position.y === b.position.y;
  const external = monitors.find((m) => !here || !sameMonitor(m, here));

  const output = new WebviewWindow(LABEL, {
    url: "output.html",
    title: "WorshipFree Output",
    width: 960,
    height: 540,
    focus: !external,
    // Hidden until it is on the right monitor, so it doesn't flash on the operator's screen.
    visible: !external,
  });

  if (external) {
    // Move it in physical pixels (monitors can have different scaling), then go full screen there.
    output.once("tauri://created", async () => {
      await output.setPosition(new PhysicalPosition(external.position.x + 40, external.position.y + 40));
      await output.setFullscreen(true);
      await output.show();
    });
  }
}

export async function closeOutputWindow(): Promise<void> {
  if (!isTauri()) return;
  const { WebviewWindow } = await import("@tauri-apps/api/webviewWindow");
  const existing = await WebviewWindow.getByLabel(LABEL);
  await existing?.close();
}
