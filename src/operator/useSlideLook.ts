import { useCallback } from "react";
import { findTheme } from "../lib/themes";
import type { ChurchProfile, LogoSettings, ResolvedSlide, Theme } from "../lib/types";
import { useAppStore } from "./appStore";

export function logoSettings(church: ChurchProfile): LogoSettings {
  return {
    mediaId: church.logoMediaId,
    position: church.logoPosition,
    size: church.logoSize,
    opacity: church.logoOpacity,
    churchName: church.name,
  };
}

/** Theme + logo for a slide, from the current church settings and themes. */
export function lookFor(slide: ResolvedSlide | undefined, themes: Theme[], church: ChurchProfile) {
  return { theme: findTheme(slide?.themeId ?? church.defaultThemeId, themes), logo: logoSettings(church) };
}

export function useSlideLook() {
  const themes = useAppStore((s) => s.themes);
  const church = useAppStore((s) => s.church);
  return useCallback((slide: ResolvedSlide | undefined) => lookFor(slide, themes, church), [themes, church]);
}
