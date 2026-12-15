import { useTheme } from "next-themes";
import { Monitor, Moon, Sun } from "lucide-react";

export type ThemeMode = "system" | "light" | "dark";

const NEXT_THEME: Record<ThemeMode, ThemeMode> = {
  system: "light",
  light: "dark",
  dark: "system",
};

const THEME_TITLE: Record<ThemeMode, string> = {
  system: "Using system theme (click for light)",
  light: "Light mode (click for dark)",
  dark: "Dark mode (click for system)",
};

function asThemeMode(theme: string | undefined): ThemeMode {
  return theme === "light" || theme === "dark" ? theme : "system";
}

/** Cycles system → light → dark, with the labels and icon for each mode. */
export function useThemeCycle() {
  const { theme, setTheme } = useTheme();
  const mode = asThemeMode(theme);
  return {
    mode,
    cycle: () => setTheme(NEXT_THEME[mode]),
    title: THEME_TITLE[mode],
  };
}

export function ThemeIcon({ mode, className }: { mode: ThemeMode; className?: string }) {
  if (mode === "system") return <Monitor className={className} />;
  if (mode === "light") return <Sun className={className} />;
  return <Moon className={className} />;
}
