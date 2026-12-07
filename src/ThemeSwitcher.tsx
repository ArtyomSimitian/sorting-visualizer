import { useEffect, useId, useRef, useState } from "react";
import { THEMES, applyTheme, getThemeOption, readSavedTheme, saveTheme } from "./themes";
import type { ThemeId } from "./themes";

export default function ThemeSwitcher() {
    const [themeId, setThemeId] = useState<ThemeId>(() => readSavedTheme());
    const [open, setOpen] = useState(false);

    const containerRef = useRef<HTMLDivElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
    const listboxId = useId();

    const activeTheme = getThemeOption(themeId);

    useEffect(() => {
        applyTheme(themeId);
        saveTheme(themeId);
    }, [themeId]);

    useEffect(() => {
        if (!open) return;

        function handlePointerDown(e: MouseEvent) {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        }

        function handleKeyDown(e: KeyboardEvent) {
            if (e.key === "Escape") {
                setOpen(false);
                triggerRef.current?.focus();
            }
        }

        document.addEventListener("mousedown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("mousedown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [open]);

    useEffect(() => {
        if (!open) return;
        const activeIdx = THEMES.findIndex((t) => t.id === themeId);
        optionRefs.current[activeIdx >= 0 ? activeIdx : 0]?.focus();
    }, [open, themeId]);

    function selectTheme(id: ThemeId) {
        setThemeId(id);
        setOpen(false);
        triggerRef.current?.focus();
    }

    function handleOptionKeyDown(e: React.KeyboardEvent<HTMLButtonElement>, idx: number) {
        if (e.key === "ArrowDown") {
            e.preventDefault();
            optionRefs.current[(idx + 1) % THEMES.length]?.focus();
        } else if (e.key === "ArrowUp") {
            e.preventDefault();
            optionRefs.current[(idx - 1 + THEMES.length) % THEMES.length]?.focus();
        } else if (e.key === "Home") {
            e.preventDefault();
            optionRefs.current[0]?.focus();
        } else if (e.key === "End") {
            e.preventDefault();
            optionRefs.current[THEMES.length - 1]?.focus();
        }
    }

    return (
        <div className="theme-switcher" ref={containerRef}>
            <button
                ref={triggerRef}
                type="button"
                className="theme-switcher__trigger"
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={listboxId}
                aria-label={`Theme: ${activeTheme.label}`}
                onClick={() => setOpen((prev) => !prev)}
            >
                <span className="theme-switcher__dots" aria-hidden="true">
                    <span className="theme-switcher__dot" style={{ background: activeTheme.swatches[0] }} />
                    <span className="theme-switcher__dot" style={{ background: activeTheme.swatches[2] }} />
                    <span className="theme-switcher__dot" style={{ background: activeTheme.swatches[3] }} />
                </span>
                <span className="theme-switcher__label">{activeTheme.label}</span>
                <span className="theme-switcher__caret" aria-hidden="true">
                    {open ? "▲" : "▼"}
                </span>
            </button>

            {open && (
                <div
                    id={listboxId}
                    className="theme-switcher__menu"
                    role="listbox"
                    aria-label="Choose a theme"
                >
                    {THEMES.map((theme, idx) => {
                        const selected = theme.id === themeId;
                        return (
                            <button
                                key={theme.id}
                                ref={(el) => {
                                    optionRefs.current[idx] = el;
                                }}
                                type="button"
                                role="option"
                                aria-selected={selected}
                                className={`theme-switcher__option${selected ? " theme-switcher__option--active" : ""}`}
                                onClick={() => selectTheme(theme.id)}
                                onKeyDown={(e) => handleOptionKeyDown(e, idx)}
                            >
                                <span className="theme-switcher__dots" aria-hidden="true">
                                    {theme.swatches.map((color, colorIdx) => (
                                        <span
                                            key={colorIdx}
                                            className="theme-switcher__dot"
                                            style={{ background: color }}
                                        />
                                    ))}
                                </span>
                                <span className="theme-switcher__option-name">{theme.label}</span>
                                <span className="theme-switcher__check" aria-hidden="true">
                                    {selected ? "✓" : ""}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
