// src/themes.ts
// Theme metadata and persistence helpers. Actual visual styles live in
// src/index.css keyed by [data-theme="..."] on <html>.

export type ThemeId =
    | "arcade-pop"
    | "midnight-synth"
    | "blueprint-studio"
    | "matcha-paper"
    | "crt-phosphor"
    | "swiss-bauhaus"
    | "sunset-vapor";

export interface ThemeOption {
    id: ThemeId;
    label: string;
    themeColor: string;
    colorScheme: "light" | "dark";
    /** [background, idle bar, active compare, sorted] */
    swatches: readonly [string, string, string, string];
}

export const DEFAULT_THEME: ThemeId = "arcade-pop";
export const THEME_STORAGE_KEY = "sorting-visualizer-theme";

export const THEMES: readonly ThemeOption[] = [
    {
        id: "arcade-pop",
        label: "Arcade Pop",
        themeColor: "#ffd23f",
        colorScheme: "light",
        swatches: ["#ffd23f", "#141414", "#ff3d7f", "#1f9bff"],
    },
    {
        id: "midnight-synth",
        label: "Midnight Synth",
        themeColor: "#0b0e1a",
        colorScheme: "dark",
        swatches: ["#0b0e1a", "#4cc9f0", "#ff2e93", "#2ef2a2"],
    },
    {
        id: "blueprint-studio",
        label: "Blueprint Studio",
        themeColor: "#123861",
        colorScheme: "dark",
        swatches: ["#123861", "#dceeff", "#ff6b35", "#5ce1e6"],
    },
    {
        id: "matcha-paper",
        label: "Matcha Paper",
        themeColor: "#f5f0e6",
        colorScheme: "light",
        swatches: ["#f5f0e6", "#384234", "#df5a3e", "#5a8f58"],
    },
    {
        id: "crt-phosphor",
        label: "CRT Phosphor",
        themeColor: "#060c07",
        colorScheme: "dark",
        swatches: ["#060c07", "#23a845", "#ffb82e", "#a6ffba"],
    },
    {
        id: "swiss-bauhaus",
        label: "Swiss Bauhaus",
        themeColor: "#f2f0eb",
        colorScheme: "light",
        swatches: ["#f2f0eb", "#171717", "#e53222", "#1c52d6"],
    },
    {
        id: "sunset-vapor",
        label: "Sunset Vapor",
        themeColor: "#180f24",
        colorScheme: "dark",
        swatches: ["#180f24", "#9366f9", "#ff6b6b", "#feca57"],
    },
] as const;

const THEME_BY_ID: Record<ThemeId, ThemeOption> = Object.fromEntries(
    THEMES.map((t) => [t.id, t])
) as Record<ThemeId, ThemeOption>;

export function isThemeId(value: unknown): value is ThemeId {
    return typeof value === "string" && value in THEME_BY_ID;
}

export function getThemeOption(id: ThemeId): ThemeOption {
    return THEME_BY_ID[id];
}

export function readSavedTheme(storage?: Pick<Storage, "getItem"> | null): ThemeId {
    const store = storage === undefined ? getBrowserStorage() : storage;
    if (!store) return DEFAULT_THEME;
    try {
        const saved = store.getItem(THEME_STORAGE_KEY);
        return isThemeId(saved) ? saved : DEFAULT_THEME;
    } catch {
        return DEFAULT_THEME;
    }
}

export function saveTheme(id: ThemeId, storage?: Pick<Storage, "setItem"> | null): void {
    const store = storage === undefined ? getBrowserStorage() : storage;
    if (!store) return;
    try {
        store.setItem(THEME_STORAGE_KEY, id);
    } catch {
        // Ignore storage write errors (e.g. private browsing quota)
    }
}

export function applyTheme(id: ThemeId, doc?: Document): void {
    const targetDoc = doc ?? (typeof document !== "undefined" ? document : undefined);
    if (!targetDoc) return;

    const option = getThemeOption(id);
    targetDoc.documentElement.dataset.theme = option.id;

    const meta = targetDoc.querySelector('meta[name="theme-color"]');
    if (meta) {
        meta.setAttribute("content", option.themeColor);
    }
}

function getBrowserStorage(): Storage | null {
    try {
        return typeof window !== "undefined" ? window.localStorage : null;
    } catch {
        return null;
    }
}
