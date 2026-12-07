import type { CSSProperties } from "react";
import type { Level } from "@/lib/planFormValidation";

export interface LevelTheme {
  label: string;
  base: string;
  dark: string;
  tint: string;
}

export const LEVEL_THEMES: Record<Level, LevelTheme> = {
  half: {
    label: "نصف صفحة",
    base: "#6B9E7F",
    dark: "#3B5746",
    tint: "#E9F0EC",
  },
  one: { label: "صفحة", base: "#6F8FB5", dark: "#3D4F64", tint: "#E9EEF4" },
  two: { label: "صفحتان", base: "#B86B6B", dark: "#653B3B", tint: "#F4E9E9" },
  four: {
    label: "أربع صفحات",
    base: "#C4A35A",
    dark: "#6C5A32",
    tint: "#F6F1E6",
  },
};

export function themeStyle(theme: LevelTheme): CSSProperties {
  return {
    "--lv-base": theme.base,
    "--lv-dark": theme.dark,
    "--lv-tint": theme.tint,
  } as CSSProperties;
}
