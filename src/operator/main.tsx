import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../styles.css";
import { App } from "./App";
import { openLibrary } from "./storage";
import { installBundledOnFirstRun } from "./packFiles";
import { applyStoredUiTheme } from "./uiTheme";
import { t } from "../i18n/core";

applyStoredUiTheme();

const root = createRoot(document.getElementById("root")!);

openLibrary().then(
  () => {
    root.render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
    // On a brand-new computer, add the song packages that come with the app.
    void installBundledOnFirstRun();
  },
  (error: unknown) => {
    // Don't run without saving: anything typed would be lost.
    console.error(error);
    root.render(
      <div className="flex h-screen items-center justify-center bg-bg p-8 text-ink">
        <div className="max-w-md space-y-3">
          <h1 className="text-lg font-bold">{t("start.failedTitle")}</h1>
          <p className="text-sm text-ink-2">{t("start.failedText")}</p>
          <p className="rounded-md bg-surface-2 px-3 py-2 font-mono text-xs text-ink-3">{error instanceof Error ? error.message : String(error)}</p>
        </div>
      </div>,
    );
  },
);
