import { useEffect } from "react";
import { actionForKey, runAction, shouldIgnoreKey, type ActionHandlers } from "../lib/keys";
import type { createPresenterStore } from "../lib/presenter";

type Store = ReturnType<typeof createPresenterStore>;

/**
 * Presenter shortcuts in the operator window (PRODUCT_PLAN.md §9; the list is in lib/keys.ts).
 * Disabled while `enabled` is false (e.g. a dialog is open).
 */
export function useKeyboardNav(store: Store, handlers: ActionHandlers, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (shouldIgnoreKey(event)) return;
      const action = actionForKey(event.key);
      if (!action) return;
      event.preventDefault();
      runAction(action, store, handlers);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [store, handlers, enabled]);
}
