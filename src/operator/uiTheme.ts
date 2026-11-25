import { useEffect, useState } from "react";

/** Look of the operator window itself (not the slides). */
export type UiTheme = "system" | "light" | "dark";

const KEY = "worshipfree.ui-theme";

function read(): UiTheme {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

const media = () => window.matchMedia("(prefers-color-scheme: dark)");

function apply(choice: UiTheme) {
  const dark = choice === "dark" || (choice === "system" && media().matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

/** Call once before the first render so there is no flash of the wrong theme. */
export function applyStoredUiTheme() {
  apply(read());
}

export function useUiTheme(): [UiTheme, (choice: UiTheme) => void] {
  const [choice, setChoice] = useState<UiTheme>(read);

  useEffect(() => {
    apply(choice);
    try {
      localStorage.setItem(KEY, choice);
    } catch {
      // Storage unavailable (private window): the choice lasts until the window closes.
    }
    if (choice !== "system") return;
    const mq = media();
    const onChange = () => apply("system");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [choice]);

  return [choice, setChoice];
}
