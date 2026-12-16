// src/App.tsx
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import "./App.css";

import bigOCheatSheet from "./assets/Big-O_Cheatsheet.png";
import swapSfxUrl from "./assets/swap.wav";
import sortedSfxUrl from "./assets/sorted.wav";

import { Link, NavLink, Route, Routes, useLocation, useSearchParams } from "react-router-dom";
import About from "./pages/About";
import Challenge from "./pages/Challenge";
import ThemeSwitcher from "./ThemeSwitcher";
import { isAlgo } from "./challenge";
import { ALGORITHMS, coalesceCompareSteps, randomArray } from "./algorithms";
import type { Algo, Step } from "./algorithms";

/* --------------------------- Audio Hook -------------------------- */

function useAudioPools(soundOn: boolean) {
    const soundOnRef = useRef(soundOn);
    useEffect(() => {
        soundOnRef.current = soundOn;
    }, [soundOn]);

    const swapPoolRef = useRef<HTMLAudioElement[]>([]);
    const sortedPoolRef = useRef<HTMLAudioElement[]>([]);
    const swapIdxRef = useRef(0);
    const sortedIdxRef = useRef(0);

    const lastSwapSoundRef = useRef(0);
    const lastSortedSoundRef = useRef(0);

    const isMobileRef = useRef(false);

    useEffect(() => {
        const mql = window.matchMedia("(pointer: coarse)");
        const update = () => {
            isMobileRef.current = mql.matches || window.innerWidth <= 768;
        };

        update();
        mql.addEventListener("change", update);
        window.addEventListener("resize", update);

        return () => {
            mql.removeEventListener("change", update);
            window.removeEventListener("resize", update);
        };
    }, []);


    function ensurePoolsLoaded() {
        if (!swapPoolRef.current.length) {
            swapPoolRef.current = Array.from({ length: 6 }, () => {
                const a = new Audio(swapSfxUrl);
                a.volume = 0.25;
                a.preload = "auto";
                return a;
            });
        }

        if (!sortedPoolRef.current.length) {
            sortedPoolRef.current = Array.from({ length: 4 }, () => {
                const a = new Audio(sortedSfxUrl);
                a.volume = 0.35;
                a.preload = "auto";
                return a;
            });
        }
    }

    useEffect(() => {
        if (soundOn) {
            ensurePoolsLoaded();
        }
    }, [soundOn]);

    async function primeAudio() {
        if (!soundOnRef.current) return;
        ensurePoolsLoaded();

        const a1 = swapPoolRef.current[0];
        const a2 = sortedPoolRef.current[0];
        try {
            if (a1) {
                a1.currentTime = 0;
                await a1.play();
                a1.pause();
                a1.currentTime = 0;
            }
        } catch {
            /* ignore */
        }
        try {
            if (a2) {
                a2.currentTime = 0;
                await a2.play();
                a2.pause();
                a2.currentTime = 0;
            }
        } catch {
            /* ignore */
        }
    }

    function playFromPool(pool: HTMLAudioElement[], idxRef: RefObject<number>) {
        if (!soundOnRef.current) return;
        if (!pool.length) return;

        const a = pool[idxRef.current];
        idxRef.current = (idxRef.current + 1) % pool.length;

        a.currentTime = 0;
        void a.play().catch(() => {});
    }

    const audioRafRef = useRef<number | null>(null);
    const pendingSwapRef = useRef(false);
    const pendingSortedRef = useRef(false);
    const pendingSwapSpeedRef = useRef(20);

    function flushQueuedAudio() {
        audioRafRef.current = null;
        if (!soundOnRef.current) return;
        ensurePoolsLoaded();
        const now = performance.now();

        if (pendingSwapRef.current) {
            pendingSwapRef.current = false;

            const speedMs = pendingSwapSpeedRef.current;
            const minGap = speedMs <= 0 ? 60 : speedMs <= 5 ? 70 : speedMs <= 15 ? 55 : 40;

            if (now - lastSwapSoundRef.current >= minGap) {
                lastSwapSoundRef.current = now;
                playFromPool(swapPoolRef.current, swapIdxRef);
            }
        }

        if (pendingSortedRef.current) {
            pendingSortedRef.current = false;

            const minGap = 140;
            if (now - lastSortedSoundRef.current >= minGap) {
                lastSortedSoundRef.current = now;
                playFromPool(sortedPoolRef.current, sortedIdxRef);
            }
        }
    }

    function scheduleAudioFlush() {
        if (audioRafRef.current != null) return;
        audioRafRef.current = requestAnimationFrame(flushQueuedAudio);
    }

    function queueSwapSound(speedMs: number) {
        if (!soundOnRef.current) return;
        ensurePoolsLoaded();
        const forceThrottle = speedMs === 0;
        if (!isMobileRef.current && !forceThrottle) {
            playFromPool(swapPoolRef.current, swapIdxRef);
            return;
        }
        pendingSwapSpeedRef.current = speedMs;
        pendingSwapRef.current = true;
        scheduleAudioFlush();
    }

    function queueSortedSound(speedMs: number) {
        if (!soundOnRef.current) return;
        ensurePoolsLoaded();
        const forceThrottle = speedMs === 0;
        if (!isMobileRef.current && !forceThrottle) {
            playFromPool(sortedPoolRef.current, sortedIdxRef);
            return;
        }
        pendingSortedRef.current = true;
        scheduleAudioFlush();
    }

    function resetSoundTimers() {
        lastSwapSoundRef.current = 0;
        lastSortedSoundRef.current = 0;
    }

    useEffect(() => {
        return () => {
            if (audioRafRef.current != null) cancelAnimationFrame(audioRafRef.current);
            swapPoolRef.current = [];
            sortedPoolRef.current = [];
        };
    }, []);

    return { primeAudio, queueSwapSound, queueSortedSound, resetSoundTimers };
}

/* ------------------------- Visualizer Page ------------------------ */

type ActivePair = { i: number; j: number } | null;

function SortingVisualizer() {
    // UI State (an ?algo= link, e.g. from the About page, picks the starting algorithm)
    const [params] = useSearchParams();
    const [algo, setAlgo] = useState<Algo>(() => {
        const fromUrl = params.get("algo");
        return isAlgo(fromUrl) ? fromUrl : "bubble";
    });
    const [n, setN] = useState(40);
    const [speedMs, setSpeedMs] = useState(20);
    const [soundOn, setSoundOn] = useState(false);

    // Force bar remount on reset/size change for clean refs/classes
    const [barsVersion, setBarsVersion] = useState(0);

    // Audio
    const { primeAudio, queueSwapSound, queueSortedSound, resetSoundTimers } = useAudioPools(soundOn);

    // Hot state in refs
    const algoRef = useRef(algo);
    const speedRef = useRef(speedMs);
    useEffect(() => void (algoRef.current = algo), [algo]);
    useEffect(() => void (speedRef.current = speedMs), [speedMs]);

    const valuesRef = useRef<number[]>(randomArray(40));
    const sortedRef = useRef<boolean[]>(new Array(40).fill(false));

    const activeRef = useRef<ActivePair>(null);
    const pendingActiveRef = useRef<ActivePair>(null);

    // DOM refs
    const barElsRef = useRef<(HTMLDivElement | null)[]>(new Array(40).fill(null));
    const comparisonsElRef = useRef<HTMLElement | null>(null);
    const swapsElRef = useRef<HTMLElement | null>(null);

    // Live operation counts (kept in refs so fast frames avoid React re-renders)
    const comparisonsRef = useRef(0);
    const swapsRef = useRef(0);

    // Runner refs
    const playingRef = useRef(false);
    const iterRef = useRef<Generator<Step, void, void> | null>(null);

    const rafIdRef = useRef<number | null>(null);
    const lastTimeRef = useRef(0);
    const accRef = useRef(0);

    const info = useMemo(() => ALGORITHMS[algo], [algo]);

    /* ---------- DOM helpers ---------- */

    function addClass(idx: number, cls: string) {
        const el = barElsRef.current[idx];
        if (el) el.classList.add(cls);
    }

    function removeClass(idx: number, cls: string) {
        const el = barElsRef.current[idx];
        if (el) el.classList.remove(cls);
    }

    function setBarHeight(idx: number, v: number) {
        const el = barElsRef.current[idx];
        if (!el) return;
        el.style.height = `${v}%`;
        el.title = String(v);
    }

    function setActivePair(next: ActivePair) {
        const prev = activeRef.current;
        if (prev) {
            removeClass(prev.i, "bar--active");
            removeClass(prev.j, "bar--active");
        }

        if (next) {
            addClass(next.i, "bar--active");
            addClass(next.j, "bar--active");
        }

        activeRef.current = next;
    }

    function clearMarks() {
        for (let i = 0; i < valuesRef.current.length; i++) {
            removeClass(i, "bar--active");
            removeClass(i, "bar--sorted");
        }
        activeRef.current = null;
        pendingActiveRef.current = null;
        sortedRef.current.fill(false);
    }

    function syncCounters() {
        if (comparisonsElRef.current) {
            comparisonsElRef.current.textContent = comparisonsRef.current.toLocaleString();
        }
        if (swapsElRef.current) {
            swapsElRef.current.textContent = swapsRef.current.toLocaleString();
        }
    }

    function resetCounters() {
        comparisonsRef.current = 0;
        swapsRef.current = 0;
        syncCounters();
    }

    /* ---------- Run control ---------- */

    function cancelRaf() {
        if (rafIdRef.current != null) {
            cancelAnimationFrame(rafIdRef.current);
            rafIdRef.current = null;
        }
    }

    function pause() {
        playingRef.current = false;
        cancelRaf();
    }

    function initIteratorIfNeeded() {
        if (iterRef.current) return;

        clearMarks();
        resetCounters();

        const raw = ALGORITHMS[algoRef.current].gen(valuesRef.current);
        iterRef.current = coalesceCompareSteps(raw, (count) => {
            comparisonsRef.current += count;
        });

        resetSoundTimers();
    }

    function applyStep(step: Step) {
        const speed = speedRef.current;

        switch (step.type) {
            case "compare":
                // latch and paint once per frame (so it shows even < 10ms)
                pendingActiveRef.current = { i: step.i, j: step.j };
                return;

            case "swap": {
                pendingActiveRef.current = { i: step.i, j: step.j };
                swapsRef.current++;
                queueSwapSound(speed);

                const a = valuesRef.current;
                const i = step.i;
                const j = step.j;

                const tmp = a[i];
                a[i] = a[j];
                a[j] = tmp;

                setBarHeight(i, a[i]);
                setBarHeight(j, a[j]);
                return;
            }

            case "overwrite":
                pendingActiveRef.current = { i: step.i, j: step.i };
                swapsRef.current++;
                queueSwapSound(speed);

                valuesRef.current[step.i] = step.value;
                setBarHeight(step.i, step.value);
                return;

            case "markSorted":
                if (sortedRef.current[step.index]) return;
                sortedRef.current[step.index] = true;
                addClass(step.index, "bar--sorted");
                queueSortedSound(speed);
                return;
        }
    }

    function advanceOneStep(): boolean {
        const it = iterRef.current;
        if (!it) return true;

        const res = it.next();
        if (res.done) {
            iterRef.current = null;
            pendingActiveRef.current = null;
            setActivePair(null);
            // The run is over: clear the playing flag so Play works again.
            playingRef.current = false;
            return true;
        }

        applyStep(res.value);
        return false;
    }

    function tick(now: number) {
        if (!playingRef.current) return;

        const speed = speedRef.current;
        const dt = now - lastTimeRef.current;
        lastTimeRef.current = now;

        // never lock the UI
        const MAX_STEPS_PER_FRAME = speed === 0 ? 900 : 240;

        let steps = 0;

        if (speed === 0) {
            while (playingRef.current && iterRef.current && steps < MAX_STEPS_PER_FRAME) {
                const done = advanceOneStep();
                steps++;
                if (done) break;
            }
        } else {
            accRef.current += dt;
            while (playingRef.current && iterRef.current && accRef.current >= speed && steps < MAX_STEPS_PER_FRAME) {
                accRef.current -= speed;
                const done = advanceOneStep();
                steps++;
                if (done) break;
            }
        }

        // paint active and sync counters ONCE per frame (after swaps/sorted updates)
        if (pendingActiveRef.current) {
            setActivePair(pendingActiveRef.current);
            pendingActiveRef.current = null;
        }
        syncCounters();

        if (playingRef.current && iterRef.current) {
            rafIdRef.current = requestAnimationFrame(tick);
        }
    }

    async function play() {
        if (playingRef.current) return;

        await primeAudio();
        initIteratorIfNeeded();

        playingRef.current = true;
        accRef.current = 0;
        lastTimeRef.current = performance.now();

        cancelRaf();
        rafIdRef.current = requestAnimationFrame(tick);
    }

    function stepOnce() {
        void primeAudio();
        initIteratorIfNeeded();

        advanceOneStep();

        // ensure a single step paints immediately
        if (pendingActiveRef.current) {
            setActivePair(pendingActiveRef.current);
            pendingActiveRef.current = null;
        }
        syncCounters();
    }

    function resetArray(newN = n) {
        pause();
        iterRef.current = null;

        // reset data + DOM refs
        valuesRef.current = randomArray(newN);
        sortedRef.current = new Array(newN).fill(false);
        activeRef.current = null;
        pendingActiveRef.current = null;
        barElsRef.current = new Array(newN).fill(null);

        resetCounters();
        resetSoundTimers();

        if (newN !== n) setN(newN);
        setBarsVersion((v) => v + 1);
    }

    useLayoutEffect(() => {
        syncCounters();
    }, []);

    // cleanup
    useEffect(() => {
        return () => pause();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    return (
        <>
            <h1>Sorting Visualizer</h1>

            <div className="visualizer">
                <div className="controls">
                    <label className="control control--sound">
                        Sound:{" "}
                        <input type="checkbox" checked={soundOn} onChange={(e) => setSoundOn(e.target.checked)} />
                    </label>

                    <label className="control control--algo">
                        Algorithm:{" "}
                        <select
                            value={algo}
                            onChange={(e) => {
                                pause(); //if changed while sorting
                                iterRef.current = null;
                                clearMarks();
                                resetCounters();
                                setAlgo(e.target.value as Algo);
                            }}
                        >
                            {Object.entries(ALGORITHMS).map(([key, a]) => (
                                <option key={key} value={key}>
                                    {a.label}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label className="control control--size">
                        Size: {n}
                        <input
                            type="range"
                            min={5}
                            max={150}
                            value={n}
                            onChange={(e) => resetArray(Number(e.target.value))}
                        />
                    </label>

                    <label className="control control--speed">
                        Speed (ms): {speedMs}
                        <input type="range" min={0} max={200} value={speedMs} onChange={(e) => setSpeedMs(Number(e.target.value))} />
                    </label>

                    <div className="buttons">
                        <button onClick={() => resetArray()}>Randomize</button>
                        <button onClick={play}>Play</button>
                        <button onClick={pause}>Pause</button>
                        <button onClick={stepOnce}>Step</button>
                    </div>
                </div>

                <div className="stage-meta" aria-label="Color legend and operation counters">
                    <ul className="legend" aria-label="Bar color legend">
                        <li className="legend__item">
                            <span className="legend__swatch legend__swatch--idle" aria-hidden="true" />
                            Unsorted
                        </li>
                        <li className="legend__item">
                            <span className="legend__swatch legend__swatch--active" aria-hidden="true" />
                            Comparing
                        </li>
                        <li className="legend__item">
                            <span className="legend__swatch legend__swatch--sorted" aria-hidden="true" />
                            Sorted
                        </li>
                    </ul>

                    <dl className="stats" aria-live="off">
                        <div className="stats__item">
                            <dt>Comparisons</dt>
                            <dd ref={comparisonsElRef} className="stats__value" />
                        </div>
                        <div className="stats__item">
                            <dt>{algo === "merge" ? "Writes" : "Swaps"}</dt>
                            <dd ref={swapsElRef} className="stats__value" />
                        </div>
                    </dl>
                </div>

                <div key={barsVersion} className="bars" data-dense={n > 60}>
                    {Array.from({ length: n }).map((_, idx) => {
                        const v = valuesRef.current[idx] ?? 0;
                        return (
                            <div
                                key={idx}
                                ref={(el) => {
                                    barElsRef.current[idx] = el;
                                }}
                                className="bar"
                                style={{ height: `${v}%` }}
                                title={`${v}`}
                            />
                        );
                    })}
                </div>
            </div>

            <div className="challenge-cta">
                <p className="challenge-cta__text">
                    Can you sort faster than <span>{info.label}</span>?
                </p>
                <Link className="challenge-cta__link" to={`/challenge?algo=${algo}`} onClick={pause}>
                    Take the challenge
                </Link>
            </div>

            <div className="explain">
                <h2 className="blankComplexity">{info.label} Complexity:</h2>
                <p>{info.time}</p>
                <p>{info.space}</p>
            </div>

            <div className="image-wrap">
                <img src={bigOCheatSheet} alt="Big-O cheat sheet" className="cheatsheet-img" />
            </div>

            <div className="source-information">
                <p>Image Source: Big-O Cheatsheet by Eric Rowell (bigocheatsheet.com), via Wikimedia Commons.</p>
            </div>

            <div className="copyright">
                <p>Copyright &#169; 2026 Artyom Simitian. All Rights Reserved</p>
            </div>
        </>
    );
}

/* ---------------------------- Router ---------------------------- */

/** Start each page at the top (links from deep in the About page would otherwise keep its scroll position). */
function ScrollToTop() {
    const { pathname } = useLocation();
    useEffect(() => {
        window.scrollTo(0, 0);
    }, [pathname]);
    return null;
}

export default function App() {
    return (
        <div className="app">
            <ScrollToTop />
            <header className="nav">
                <nav className="nav__tabs" aria-label="Main">
                    <NavLink className="nav__link" to="/" end>
                        Home
                    </NavLink>
                    <NavLink className="nav__link" to="/about">
                        About
                    </NavLink>
                    <NavLink className="nav__link" to="/challenge">
                        Challenge
                    </NavLink>
                </nav>
                <ThemeSwitcher />
            </header>

            <Routes>
                <Route path="/" element={<SortingVisualizer />} />
                <Route path="/about" element={<About />} />
                <Route path="/challenge" element={<Challenge />} />
                <Route path="*" element={<div>Page not found</div>} />
            </Routes>
        </div>
    );
}
