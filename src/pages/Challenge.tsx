import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import "./Challenge.css";

import { ALGORITHMS } from "../algorithms";
import type { Algo, Step } from "../algorithms";
import {
    CHALLENGE_SIZES,
    DEFAULT_DIFFICULTY,
    DEFAULT_SIZE,
    DIFFICULTIES,
    bestTimeKey,
    challengeArray,
    countTimedSteps,
    formatSeconds,
    isAlgo,
    isChallengeSize,
    isDifficulty,
    isSortedAsc,
    moveItem,
    recordSteps,
    swapItems,
} from "../challenge";
import type { ChallengeSize, Difficulty } from "../challenge";

type Phase = "idle" | "countdown" | "racing";

type AlgoView = {
    arr: number[];
    active: [number, number] | null;
    sorted: boolean[];
};

type DragState = {
    pointerId: number;
    value: number;
    startIndex: number;
    index: number;
    startX: number;
    moved: boolean;
};

/** After the player finishes first, the algorithm's remaining steps replay this much faster. */
const FAST_FORWARD = 25;
const COUNTDOWN_TICK_MS = 700;
/** Pointer travel (px) before a press counts as a drag instead of a tap. */
const DRAG_THRESHOLD = 6;

function readBest(key: string): number | null {
    try {
        const raw = window.localStorage.getItem(key);
        const v = raw == null ? NaN : Number(raw);
        return Number.isFinite(v) ? v : null;
    } catch {
        return null;
    }
}

function writeBest(key: string, ms: number) {
    try {
        window.localStorage.setItem(key, String(Math.round(ms)));
    } catch {
        /* storage may be unavailable (private mode); best times are optional */
    }
}

function idleView(arr: number[]): AlgoView {
    return { arr, active: null, sorted: new Array(arr.length).fill(false) };
}

export default function Challenge() {
    /* ---------- Settings (kept in the URL so a challenge can be linked) ---------- */

    const [params, setParams] = useSearchParams();
    const algoParam = params.get("algo");
    const sizeParam = Number(params.get("bars"));
    const levelParam = params.get("level");

    const algo: Algo = isAlgo(algoParam) ? algoParam : "bubble";
    const n: ChallengeSize = isChallengeSize(sizeParam) ? sizeParam : DEFAULT_SIZE;
    const difficulty: Difficulty = isDifficulty(levelParam) ? levelParam : DEFAULT_DIFFICULTY;

    const info = ALGORITHMS[algo];
    const stepMs = DIFFICULTIES[difficulty].stepMs;

    function updateSetting(key: "algo" | "bars" | "level", value: string, nextN = n) {
        const next = new URLSearchParams(params);
        next.set(key, value);
        setParams(next, { replace: true });
        resetToIdle(nextN);
    }

    /* ---------- Race state ---------- */

    const [phase, setPhase] = useState<Phase>("idle");
    const [countdown, setCountdown] = useState(3);

    const [userArr, setUserArr] = useState<number[]>(() => challengeArray(n));
    const [moves, setMoves] = useState(0);
    const [selected, setSelected] = useState<number | null>(null);
    const [dragValue, setDragValue] = useState<number | null>(null);

    const [algoView, setAlgoView] = useState<AlgoView>(() => idleView(userArr.slice()));
    const [algoSteps, setAlgoSteps] = useState(0);
    const [algoTotalSteps, setAlgoTotalSteps] = useState(0);
    const [algoDone, setAlgoDone] = useState(false);

    const [elapsed, setElapsed] = useState(0);
    const [userTime, setUserTime] = useState<number | null>(null);
    const [gaveUp, setGaveUp] = useState(false);
    const [best, setBest] = useState<number | null>(() => readBest(bestTimeKey(algo, n, difficulty)));
    const [newBest, setNewBest] = useState(false);

    // Hot values the animation frame and pointer handlers read without re-rendering.
    const startRef = useRef(0);
    const userArrRef = useRef(userArr);
    const userDoneAtRef = useRef<number | null>(null); // elapsed ms when the player finished or gave up
    const userDoneWallRef = useRef(0); // performance.now() at that moment
    const stepsRef = useRef<Step[]>([]);
    const stepIdxRef = useRef(0);
    const timedAppliedRef = useRef(0);
    const algoLiveRef = useRef<AlgoView>(idleView([]));
    const algoDoneRef = useRef(false);
    const rafRef = useRef<number | null>(null);
    const countdownTimerRef = useRef<number | null>(null);
    const dragRef = useRef<DragState | null>(null);
    const userBarsRef = useRef<HTMLDivElement | null>(null);
    const arenaRef = useRef<HTMLDivElement | null>(null);

    const racing = phase === "racing";
    const playerFinished = userTime != null || gaveUp;
    const canMove = racing && !playerFinished;
    const algoTotalMs = algoTotalSteps * stepMs;

    function stopTimers() {
        if (rafRef.current != null) cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
        if (countdownTimerRef.current != null) window.clearTimeout(countdownTimerRef.current);
        countdownTimerRef.current = null;
    }

    useEffect(() => stopTimers, []);

    function resetToIdle(nextN: number = n) {
        stopTimers();
        dragRef.current = null;
        userDoneAtRef.current = null;
        const preview = challengeArray(nextN);
        userArrRef.current = preview;
        setUserArr(preview);
        setAlgoView(idleView(preview.slice()));
        setPhase("idle");
        setMoves(0);
        setSelected(null);
        setDragValue(null);
        setAlgoSteps(0);
        setAlgoTotalSteps(0);
        setAlgoDone(false);
        setElapsed(0);
        setUserTime(null);
        setGaveUp(false);
        setNewBest(false);
    }

    function startCountdown() {
        resetToIdle();
        setBest(readBest(bestTimeKey(algo, n, difficulty)));
        setPhase("countdown");
        setCountdown(3);

        // On phones, bring both racers on screen (the settings hide while racing).
        if (window.matchMedia("(max-width: 640px)").matches) {
            requestAnimationFrame(() => {
                const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
                arenaRef.current?.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
            });
        }

        let left = 3;
        const tick = () => {
            left--;
            if (left > 0) {
                setCountdown(left);
                countdownTimerRef.current = window.setTimeout(tick, COUNTDOWN_TICK_MS);
            } else {
                countdownTimerRef.current = null;
                beginRace();
            }
        };
        countdownTimerRef.current = window.setTimeout(tick, COUNTDOWN_TICK_MS);
    }

    function beginRace() {
        // A fresh shuffle at "Go", so nobody gets to plan during the countdown.
        const arr = challengeArray(n);
        const steps = recordSteps(algo, arr);

        userArrRef.current = arr.slice();
        setUserArr(arr.slice());

        stepsRef.current = steps;
        stepIdxRef.current = 0;
        timedAppliedRef.current = 0;
        algoDoneRef.current = false;
        algoLiveRef.current = idleView(arr.slice());
        setAlgoView(idleView(arr.slice()));
        setAlgoTotalSteps(countTimedSteps(steps));

        startRef.current = performance.now();
        setPhase("racing");
        rafRef.current = requestAnimationFrame(frame);
    }

    /* ---------- Algorithm playback ---------- */

    function applyAlgoStep(view: AlgoView, step: Step) {
        switch (step.type) {
            case "compare":
                view.active = [step.i, step.j];
                return;
            case "swap": {
                const a = view.arr;
                [a[step.i], a[step.j]] = [a[step.j], a[step.i]];
                view.active = [step.i, step.j];
                return;
            }
            case "overwrite":
                view.arr[step.i] = step.value;
                view.active = [step.i, step.i];
                return;
            case "markSorted":
                view.sorted[step.index] = true;
                return;
        }
    }

    function frame(now: number) {
        const sinceStart = now - startRef.current;

        // The algorithm's clock. Once the player is done, its remaining steps fast-forward.
        const doneAt = userDoneAtRef.current;
        const algoClock = doneAt == null ? sinceStart : doneAt + (now - userDoneWallRef.current) * FAST_FORWARD;
        const target = Math.floor(algoClock / stepMs);

        const steps = stepsRef.current;
        const view = algoLiveRef.current;
        let changed = false;
        while (stepIdxRef.current < steps.length) {
            const step = steps[stepIdxRef.current];
            if (step.type !== "markSorted") {
                if (timedAppliedRef.current >= target) break;
                timedAppliedRef.current++;
            }
            applyAlgoStep(view, step);
            stepIdxRef.current++;
            changed = true;
        }

        if (changed) {
            const finished = stepIdxRef.current >= steps.length;
            setAlgoView({
                arr: view.arr.slice(),
                active: finished ? null : view.active,
                sorted: view.sorted.slice(),
            });
            setAlgoSteps(timedAppliedRef.current);
            if (finished && !algoDoneRef.current) {
                algoDoneRef.current = true;
                setAlgoDone(true);
            }
        }

        if (doneAt == null) setElapsed(sinceStart);

        if (algoDoneRef.current && doneAt != null) {
            rafRef.current = null;
            return;
        }
        rafRef.current = requestAnimationFrame(frame);
    }

    /* ---------- Player moves ---------- */

    function commitUserArr(next: number[], countsAsMove: boolean) {
        userArrRef.current = next;
        setUserArr(next);
        if (countsAsMove) setMoves((m) => m + 1);

        if (isSortedAsc(next) && userDoneAtRef.current == null) {
            const now = performance.now();
            const time = now - startRef.current;
            userDoneAtRef.current = time;
            userDoneWallRef.current = now;
            setUserTime(time);
            setElapsed(time);
            setSelected(null);

            const key = bestTimeKey(algo, n, difficulty);
            const prev = readBest(key);
            if (prev == null || time < prev) {
                writeBest(key, time);
                setBest(Math.round(time));
                setNewBest(true);
            }

            // The animation loop may have stopped already if the algorithm finished first.
            if (rafRef.current == null && !algoDoneRef.current) rafRef.current = requestAnimationFrame(frame);
        }
    }

    function giveUp() {
        if (!canMove) return;
        const now = performance.now();
        userDoneAtRef.current = now - startRef.current;
        userDoneWallRef.current = now;
        setGaveUp(true);
        setSelected(null);
        if (rafRef.current == null && !algoDoneRef.current) rafRef.current = requestAnimationFrame(frame);
    }

    function indexAtX(clientX: number): number {
        const stage = userBarsRef.current;
        const count = userArrRef.current.length;
        if (!stage || !stage.firstElementChild || !stage.lastElementChild) return 0;
        const left = stage.firstElementChild.getBoundingClientRect().left;
        const right = stage.lastElementChild.getBoundingClientRect().right;
        const slot = (right - left) / count;
        return Math.max(0, Math.min(count - 1, Math.floor((clientX - left) / slot)));
    }

    function onPointerDown(e: PointerEvent<HTMLDivElement>, value: number) {
        if (!canMove || dragRef.current) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        const index = userArrRef.current.indexOf(value);
        dragRef.current = { pointerId: e.pointerId, value, startIndex: index, index, startX: e.clientX, moved: false };
    }

    function onPointerMove(e: PointerEvent<HTMLDivElement>) {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== e.pointerId || !canMove) return;

        if (!drag.moved) {
            if (Math.abs(e.clientX - drag.startX) < DRAG_THRESHOLD) return;
            drag.moved = true;
            setDragValue(drag.value);
            setSelected(null);
        }

        const to = indexAtX(e.clientX);
        if (to !== drag.index) {
            const next = moveItem(userArrRef.current, drag.index, to);
            drag.index = to;
            userArrRef.current = next;
            setUserArr(next);
        }
    }

    function onPointerUp(e: PointerEvent<HTMLDivElement>) {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== e.pointerId) return;
        dragRef.current = null;
        setDragValue(null);
        if (!canMove) return;

        if (drag.moved) {
            // The bar already moved while dragging; now count it and check for a win.
            commitUserArr(userArrRef.current, drag.index !== drag.startIndex);
        } else {
            tapBar(drag.startIndex);
        }
    }

    function onPointerCancel(e: PointerEvent<HTMLDivElement>) {
        const drag = dragRef.current;
        if (!drag || drag.pointerId !== e.pointerId) return;
        dragRef.current = null;
        setDragValue(null);
        if (drag.moved && canMove) commitUserArr(userArrRef.current, drag.index !== drag.startIndex);
    }

    /** Tap one bar, then another, to swap them. */
    function tapBar(index: number) {
        if (selected == null) {
            setSelected(index);
        } else if (selected === index) {
            setSelected(null);
        } else {
            setSelected(null);
            commitUserArr(swapItems(userArrRef.current, selected, index), true);
        }
    }

    function onBarKeyDown(e: KeyboardEvent<HTMLDivElement>, index: number) {
        if (!canMove) return;
        const last = userArrRef.current.length - 1;
        if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
            e.preventDefault();
            const to = e.key === "ArrowLeft" ? Math.max(0, index - 1) : Math.min(last, index + 1);
            if (to !== index) commitUserArr(moveItem(userArrRef.current, index, to), true);
        } else if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            tapBar(index);
        }
    }

    // Keep keyboard focus on a bar after it moves (bars are keyed by value).
    const focusValueRef = useRef<number | null>(null);
    useEffect(() => {
        const v = focusValueRef.current;
        if (v == null || !userBarsRef.current) return;
        const el = userBarsRef.current.querySelector<HTMLElement>(`[data-value="${v}"]`);
        if (el && document.activeElement !== el) el.focus();
    }, [userArr]);

    /* ---------- Result ---------- */

    let result: { tone: "win" | "lose" | "neutral"; title: string; detail: string } | null = null;
    if (racing && userTime != null) {
        const diff = Math.abs(algoTotalMs - userTime);
        if (userTime < algoTotalMs) {
            result = {
                tone: "win",
                title: `You beat ${info.label}!`,
                detail: `${formatSeconds(userTime)} vs ${formatSeconds(algoTotalMs)}, ${formatSeconds(diff)} faster, in ${moves} ${moves === 1 ? "move" : "moves"}.`,
            };
        } else {
            result = {
                tone: "lose",
                title: `${info.label} wins by ${formatSeconds(diff)}`,
                detail: `You sorted it in ${formatSeconds(userTime)} with ${moves} ${moves === 1 ? "move" : "moves"}. ${info.label} needed ${formatSeconds(algoTotalMs)}.`,
            };
        }
    } else if (racing && gaveUp) {
        result = {
            tone: "neutral",
            title: "You gave up",
            detail: `${info.label} needs ${algoTotalSteps} steps, ${formatSeconds(algoTotalMs)} at ${stepMs} ms a step.`,
        };
    }

    const userClock = userTime ?? elapsed;
    const algoClockText = algoDone ? formatSeconds(algoTotalMs) : formatSeconds(Math.min(elapsed, algoTotalMs));
    const settingsLocked = phase === "countdown" || (racing && !playerFinished);

    return (
        <div className="challenge">
            <h1 className="challenge__title">
                Can you sort faster than <span className="challenge__algo">{info.label}</span>?
            </h1>

            <div className="challenge-settings" aria-label="Challenge settings" data-collapsed={phase !== "idle"}>
                <label className="challenge-settings__field">
                    Algorithm
                    <select
                        value={algo}
                        disabled={settingsLocked}
                        onChange={(e) => {
                            updateSetting("algo", e.target.value);
                            setBest(readBest(bestTimeKey(e.target.value as Algo, n, difficulty)));
                        }}
                    >
                        {Object.entries(ALGORITHMS).map(([key, a]) => (
                            <option key={key} value={key}>
                                {a.label}
                            </option>
                        ))}
                    </select>
                </label>

                <fieldset className="challenge-settings__field" disabled={settingsLocked}>
                    <legend>Bars</legend>
                    <div className="segmented">
                        {CHALLENGE_SIZES.map((size) => (
                            <button
                                key={size}
                                type="button"
                                className="segmented__option"
                                aria-pressed={size === n}
                                onClick={() => {
                                    updateSetting("bars", String(size), size);
                                    setBest(readBest(bestTimeKey(algo, size, difficulty)));
                                }}
                            >
                                {size}
                            </button>
                        ))}
                    </div>
                </fieldset>

                <fieldset className="challenge-settings__field" disabled={settingsLocked}>
                    <legend>
                        Algorithm speed <span className="challenge-settings__hint">{stepMs} ms per step</span>
                    </legend>
                    <div className="segmented">
                        {(Object.keys(DIFFICULTIES) as Difficulty[]).map((d) => (
                            <button
                                key={d}
                                type="button"
                                className="segmented__option"
                                aria-pressed={d === difficulty}
                                onClick={() => {
                                    updateSetting("level", d);
                                    setBest(readBest(bestTimeKey(algo, n, d)));
                                }}
                            >
                                {DIFFICULTIES[d].label}
                            </button>
                        ))}
                    </div>
                </fieldset>

                <div className="challenge-settings__actions">
                    {canMove ? (
                        <button type="button" onClick={giveUp}>
                            Give up
                        </button>
                    ) : (
                        <>
                            {phase === "racing" && (
                                <button type="button" className="challenge-settings__edit" onClick={() => resetToIdle()}>
                                    Settings
                                </button>
                            )}
                            <button
                                type="button"
                                className="challenge-start"
                                onClick={startCountdown}
                                disabled={phase === "countdown"}
                            >
                                {phase === "idle" ? "Start" : "Play again"}
                            </button>
                        </>
                    )}
                </div>
            </div>

            <p className="challenge-hint">
                Sort the bars shortest to tallest. <strong>Drag</strong> a bar to move it, or <strong>tap two bars</strong> to swap
                them.
            </p>

            <div className="arena" ref={arenaRef}>
                <section className="race-panel race-panel--you" aria-label="Your bars">
                    <header className="race-panel__head">
                        <h2>You</h2>
                        <span className="race-panel__meta">
                            {moves} {moves === 1 ? "move" : "moves"}
                        </span>
                        <span className="race-panel__clock">{formatSeconds(userClock)}</span>
                    </header>

                    <div
                        ref={userBarsRef}
                        className="race-bars race-bars--you"
                        data-interactive={canMove}
                        data-done={userTime != null}
                    >
                        {userArr.map((v, idx) => {
                            const classes = ["bar"];
                            if (userTime != null) classes.push("bar--sorted");
                            if (dragValue === v) classes.push("bar--dragging");
                            if (selected === idx) classes.push("bar--selected");
                            return (
                                <div
                                    key={v}
                                    data-value={v}
                                    className="race-col"
                                    role="button"
                                    tabIndex={canMove ? 0 : -1}
                                    aria-label={`Bar ${v}, position ${idx + 1} of ${userArr.length}`}
                                    aria-pressed={selected === idx}
                                    onPointerDown={(e) => onPointerDown(e, v)}
                                    onPointerMove={onPointerMove}
                                    onPointerUp={onPointerUp}
                                    onPointerCancel={onPointerCancel}
                                    onFocus={() => (focusValueRef.current = v)}
                                    onBlur={() => (focusValueRef.current = null)}
                                    onKeyDown={(e) => onBarKeyDown(e, idx)}
                                >
                                    <div className={classes.join(" ")} style={{ height: `${v}%` }} />
                                </div>
                            );
                        })}

                        {phase !== "racing" && (
                            <div className="race-overlay" aria-live="assertive">
                                {phase === "countdown" ? (
                                    <span className="race-overlay__count">{countdown}</span>
                                ) : (
                                    <span className="race-overlay__text">Press Start</span>
                                )}
                            </div>
                        )}
                    </div>
                </section>

                <section className="race-panel race-panel--algo" aria-label={`${info.label} bars`}>
                    <header className="race-panel__head">
                        <h2>{info.label}</h2>
                        <span className="race-panel__meta">
                            {racing ? `${algoSteps}/${algoTotalSteps} steps` : `${stepMs} ms/step`}
                        </span>
                        <span className="race-panel__clock">{algoClockText}</span>
                    </header>

                    <div className="race-bars race-bars--algo">
                        {algoView.arr.map((v, idx) => {
                            const classes = ["bar"];
                            if (algoView.sorted[idx]) classes.push("bar--sorted");
                            if (algoView.active && (algoView.active[0] === idx || algoView.active[1] === idx)) {
                                classes.push("bar--active");
                            }
                            return (
                                <div key={idx} className="race-col">
                                    <div className={classes.join(" ")} style={{ height: `${v}%` }} />
                                </div>
                            );
                        })}
                        {phase !== "racing" && <div className="race-overlay race-overlay--dim" aria-hidden="true" />}
                    </div>
                </section>
            </div>

            <div className="challenge-status" aria-live="polite">
                {result ? (
                    <div className={`result result--${result.tone}`}>
                        <p className="result__title">{result.title}</p>
                        <p className="result__detail">{result.detail}</p>
                        {best != null && (
                            <p className="result__best">
                                {newBest ? "New personal best! " : "Personal best: "}
                                {formatSeconds(best)} ({info.label}, {n} bars, {DIFFICULTIES[difficulty].label})
                            </p>
                        )}
                    </div>
                ) : racing && algoDone ? (
                    <div className="result result--lose">
                        <p className="result__title">
                            {info.label} finished in {formatSeconds(algoTotalMs)}
                        </p>
                        <p className="result__detail">Keep going to see your time.</p>
                    </div>
                ) : phase === "idle" && best != null ? (
                    <p className="challenge-best">
                        Personal best: {formatSeconds(best)} ({info.label}, {n} bars, {DIFFICULTIES[difficulty].label})
                    </p>
                ) : null}
            </div>

            <p className="challenge-back">
                <Link to="/">← Back to the visualizer</Link>
            </p>
        </div>
    );
}
