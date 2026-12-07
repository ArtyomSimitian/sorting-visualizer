import { describe, expect, it } from "vitest";
import {
    DEFAULT_THEME,
    THEME_STORAGE_KEY,
    THEMES,
    applyTheme,
    getThemeOption,
    isThemeId,
    readSavedTheme,
    saveTheme,
} from "./themes";

describe("themes", () => {
    it("exposes unique theme ids including the default theme", () => {
        const ids = THEMES.map((t) => t.id);
        expect(new Set(ids).size).toBe(THEMES.length);
        expect(ids).toContain(DEFAULT_THEME);
    });

    it("validates theme ids accurately", () => {
        for (const theme of THEMES) {
            expect(isThemeId(theme.id)).toBe(true);
            expect(getThemeOption(theme.id)).toEqual(theme);
        }
        expect(isThemeId("unknown-theme")).toBe(false);
        expect(isThemeId("")).toBe(false);
        expect(isThemeId(null)).toBe(false);
        expect(isThemeId(42)).toBe(false);
    });

    it("reads saved theme and falls back to default on missing, invalid, or failing storage", () => {
        const map = new Map<string, string>();
        const memoryStorage = {
            getItem: (key: string) => map.get(key) ?? null,
            setItem: (key: string, value: string) => {
                map.set(key, value);
            },
        };

        expect(readSavedTheme(null)).toBe(DEFAULT_THEME);
        expect(readSavedTheme(memoryStorage)).toBe(DEFAULT_THEME);

        saveTheme("midnight-synth", memoryStorage);
        expect(map.get(THEME_STORAGE_KEY)).toBe("midnight-synth");
        expect(readSavedTheme(memoryStorage)).toBe("midnight-synth");

        map.set(THEME_STORAGE_KEY, "nonexistent");
        expect(readSavedTheme(memoryStorage)).toBe(DEFAULT_THEME);

        const throwingStorage = {
            getItem: () => {
                throw new Error("blocked");
            },
            setItem: () => {
                throw new Error("blocked");
            },
        };
        expect(readSavedTheme(throwingStorage)).toBe(DEFAULT_THEME);
        expect(() => saveTheme("crt-phosphor", throwingStorage)).not.toThrow();
    });

    it("applies data-theme and updates theme-color meta tag", () => {
        let metaContent = "";
        const fakeDoc = {
            documentElement: { dataset: {} as DOMStringMap },
            querySelector: (selector: string) =>
                selector === 'meta[name="theme-color"]'
                    ? {
                          setAttribute: (name: string, value: string) => {
                              if (name === "content") metaContent = value;
                          },
                      }
                    : null,
        } as unknown as Document;

        applyTheme("blueprint-studio", fakeDoc);

        expect(fakeDoc.documentElement.dataset.theme).toBe("blueprint-studio");
        expect(metaContent).toBe(getThemeOption("blueprint-studio").themeColor);
    });
});
