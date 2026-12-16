import { useEffect, useMemo, useRef, useState } from "react";
import type { RefObject } from "react";
import { Link } from "react-router-dom";
import "./About.css";

import { ALGORITHMS } from "../algorithms";
import type { Algo, Step } from "../algorithms";
import {
    ALGO_ORDER,
    INPUT_SHAPES,
    RACE_SIZES,
    formatAtGigaOps,
    formatCount,
    makeInput,
    nLogN,
    raceAll,
    seededRandom,
} from "../about";
import type { InputShape } from "../about";

/* ------------------------------ Content ------------------------------ */

type AlgoInfo = {
    tagline: string;
    idea: string;
    steps: string[];
    best: string;
    avg: string;
    worst: string;
    space: string;
    stable: boolean;
    goodFor: string;
};

const INFO: Record<Algo, AlgoInfo> = {
    bubble: {
        tagline: "The one everyone learns first",
        idea: "Walk the list and swap any two neighbours that are out of order. Each pass carries the largest remaining value to the end, like a bubble rising.",
        steps: [
            "Compare each pair of neighbours, left to right.",
            "Swap them if the left one is bigger.",
            "Repeat on a shorter list. Stop early if a pass makes no swaps.",
        ],
        best: "O(n)",
        avg: "O(n²)",
        worst: "O(n²)",
        space: "O(1)",
        stable: true,
        goodFor: "Learning. It is the easiest sort to follow, and that is its real job.",
    },
    insertion: {
        tagline: "How you sort a hand of cards",
        idea: "Keep a sorted part at the front. Take the next value and slide it left until it sits next to something no bigger than itself.",
        steps: [
            "Treat the first value as a sorted list of one.",
            "Take the next value and slide it left past every bigger value.",
            "Repeat until every value has joined the sorted part.",
        ],
        best: "O(n)",
        avg: "O(n²)",
        worst: "O(n²)",
        space: "O(1)",
        stable: true,
        goodFor: "Small or nearly sorted lists. Real libraries use it for short runs.",
    },
    selection: {
        tagline: "Pick the smallest, every time",
        idea: "Scan the unsorted part for its smallest value and swap it to the front. That position is then final.",
        steps: [
            "Scan the unsorted part and remember the smallest value.",
            "Swap it into the first unsorted position.",
            "Repeat on what is left.",
        ],
        best: "O(n²)",
        avg: "O(n²)",
        worst: "O(n²)",
        space: "O(1)",
        stable: false,
        goodFor: "When writing is costly. It never makes more than n − 1 swaps.",
    },
    merge: {
        tagline: "Divide, conquer, zip back together",
        idea: "Split the list in half again and again until each piece holds one value, then merge the sorted pieces back together in order.",
        steps: [
            "Split the list into two halves.",
            "Sort each half the same way (down to single values).",
            "Merge the two sorted halves by repeatedly taking the smaller front value.",
        ],
        best: "O(n log n)",
        avg: "O(n log n)",
        worst: "O(n log n)",
        space: "O(n)",
        stable: true,
        goodFor: "Predictable speed, keeping equal items in order, and data too big for memory.",
    },
    quick: {
        tagline: "Fast in practice, with a catch",
        idea: "Pick a pivot, move everything smaller to its left and everything bigger to its right, then sort each side the same way.",
        steps: [
            "Pick a pivot (this site uses the middle value).",
            "Partition: smaller values go left of the pivot, the rest go right.",
            "The pivot is now in its final place. Sort each side the same way.",
        ],
        best: "O(n log n)",
        avg: "O(n log n)",
        worst: "O(n²)",
        space: "O(log n)",
        stable: false,
        goodFor: "General-purpose sorting in memory. Bad pivots (or many equal values) can slow it down.",
    },
    heap: {
        tagline: "A tournament tree in an array",
        idea: "Arrange the values as a max-heap so the largest sits at the root. Swap the root to the end, shrink the heap, and repeat.",
        steps: [
            "Build a max-heap: every parent is at least as big as its children.",
            "Swap the root (the largest value) to the end of the heap.",
            "Shrink the heap by one and sift the new root down. Repeat.",
        ],
        best: "O(n log n)",
        avg: "O(n log n)",
        worst: "O(n log n)",
        space: "O(1)",
        stable: false,
        goodFor: "A guaranteed O(n log n) with no extra memory. Libraries fall back to it when quick sort struggles.",
    },
};

const SHAPE_NOTES: Record<InputShape, string> = {
    random: "On random data the O(n log n) sorts (merge, quick and heap) pull away, and the gap grows with every bar you add.",
    nearly: "Insertion sort only slides a few values a short way, so it beats the \u201cfast\u201d sorts. That is why real libraries use it for short or almost-sorted runs.",
    reversed: "Every pair starts out of order: the worst case for bubble and insertion sort. Selection sort still makes very few writes.",
    few: "With lots of equal values, this quick sort puts every tie on the same side of the pivot and slows toward O(n²) at larger sizes. Merge sort doesn't mind.",
};

const PICKS: { q: string; algo: Algo; why: string }[] = [
    { q: "Small list, or almost sorted already?", algo: "insertion", why: "Very little moves, so it finishes in close to one pass." },
    { q: "Need guaranteed speed and equal items kept in order?", algo: "merge", why: "O(n log n) every time, and it is stable." },
    { q: "Sorting in memory and want the best average speed?", algo: "quick", why: "Tight loops and few moves make it fast in practice." },
    { q: "Guaranteed O(n log n) with no extra memory?", algo: "heap", why: "It sorts in place and has no bad inputs." },
    { q: "Writes are expensive (like flash memory)?", algo: "selection", why: "At most n − 1 swaps, whatever the input." },
    { q: "Learning how sorting works?", algo: "bubble", why: "Each step is easy to see, which is exactly why it is here." },
];

const IN_THE_WILD: { where: string; what: string }[] = [
    { where: "JavaScript (V8: Chrome, Node.js)", what: "TimSort: merge sort that finds runs already in order, with insertion sort for short runs." },
    { where: "Python", what: "Timsort, the same idea (with the Powersort merge policy since Python 3.11)." },
    { where: "C++ std::sort", what: "Introsort in the major compilers: quick sort, switching to heap sort if it goes too deep, and insertion sort for small ranges." },
    { where: "Java", what: "Dual-pivot quick sort for primitive arrays, TimSort for objects (where stability matters)." },
];

const GROWTH_NS = [10, 100, 1_000, 10_000, 1_000_000];

const SECTIONS = [
    { id: "algorithms", label: "The six sorts" },
    { id: "head-to-head", label: "Head to head" },
    { id: "big-o", label: "Big O" },
    { id: "cheat-sheet", label: "Cheat sheet" },
    { id: "which-sort", label: "Which sort?" },
    { id: "project", label: "The project" },
];

/* ------------------------------ Hooks ------------------------------ */

function useInView(ref: RefObject<HTMLElement | null>) {
    // Without IntersectionObserver, treat everything as visible.
    const [inView, setInView] = useState(() => typeof IntersectionObserver === "undefined");
    useEffect(() => {
        const el = ref.current;
        if (!el || typeof IntersectionObserver === "undefined") return;
        const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: "60px" });
        io.observe(el);
        return () => io.disconnect();
    }, [ref]);
    return inView;
}

function usePrefersReducedMotion() {
    const [reduced, setReduced] = useState(
        () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
    );
    useEffect(() => {
        const mql = window.matchMedia?.("(prefers-reduced-motion: reduce)");
        if (!mql) return;
        const update = () => setReduced(mql.matches);
        mql.addEventListener("change", update);
        return () => mql.removeEventListener("change", update);
    }, []);
    return reduced;
}

/* --------------------------- Mini visualizer --------------------------- */

type MiniView = { arr: number[]; active: [number, number] | null; sorted: boolean[] };
type MiniRun = { algo: Algo; arr: number[]; sorted: boolean[]; steps: Step[]; i: number; delay: number };

/** How long one full sort should take on screen, whatever its step count. */
const RUN_MS = 5200;
const HOLD_MS = 1400;
const SHOW_INPUT_MS = 500;

function MiniSort({ algos, bars = 16, label }: { algos: Algo[]; bars?: number; label?: boolean }) {
    const rootRef = useRef<HTMLDivElement>(null);
    const inView = useInView(rootRef);
    const reduced = usePrefersReducedMotion();
    const [choice, setChoice] = useState<boolean | null>(null); // null: follow the motion preference
    const playing = choice ?? !reduced;

    const firstInput = useMemo(() => makeInput("random", bars), [bars]);
    const nextInputRef = useRef<number[]>(firstInput);
    const runRef = useRef<MiniRun | null>(null);
    const runCountRef = useRef(0);

    const [view, setView] = useState<MiniView>(() => ({
        arr: firstInput,
        active: null,
        sorted: new Array(bars).fill(false),
    }));
    const [shownAlgo, setShownAlgo] = useState<Algo>(algos[0]);

    useEffect(() => {
        if (!playing || !inView) return;
        let timer: number | undefined;

        const startRun = (): MiniRun => {
            const algo = algos[runCountRef.current % algos.length];
            const arr = nextInputRef.current.slice();
            nextInputRef.current = makeInput("random", bars);
            const steps = [...ALGORITHMS[algo].gen(arr)];
            const delay = Math.min(110, Math.max(16, RUN_MS / Math.max(1, steps.length)));
            return { algo, arr, sorted: new Array(arr.length).fill(false), steps, i: 0, delay };
        };

        const tick = () => {
            let r = runRef.current;
            if (!r) {
                r = runRef.current = startRun();
                setShownAlgo(r.algo);
                setView({ arr: r.arr.slice(), active: null, sorted: r.sorted.slice() });
                timer = window.setTimeout(tick, SHOW_INPUT_MS);
                return;
            }
            if (r.i >= r.steps.length) {
                setView({ arr: r.arr.slice(), active: null, sorted: r.sorted.slice() });
                runRef.current = null;
                runCountRef.current++;
                timer = window.setTimeout(tick, HOLD_MS);
                return;
            }

            const s = r.steps[r.i++];
            let active: [number, number] | null = null;
            if (s.type === "compare") active = [s.i, s.j];
            else if (s.type === "swap") {
                [r.arr[s.i], r.arr[s.j]] = [r.arr[s.j], r.arr[s.i]];
                active = [s.i, s.j];
            } else if (s.type === "overwrite") {
                r.arr[s.i] = s.value;
                active = [s.i, s.i];
            } else r.sorted[s.index] = true;

            setView({ arr: r.arr.slice(), active, sorted: r.sorted.slice() });
            timer = window.setTimeout(tick, r.delay);
        };

        timer = window.setTimeout(tick, runRef.current ? runRef.current.delay : 250);
        return () => window.clearTimeout(timer);
    }, [playing, inView, algos, bars]);

    const name = ALGORITHMS[shownAlgo].label;

    return (
        <div className="mini" ref={rootRef}>
            <div className="mini__stage" role="img" aria-label={`Animated bars being sorted by ${name}`}>
                {view.arr.map((v, idx) => {
                    const isActive = view.active != null && (view.active[0] === idx || view.active[1] === idx);
                    const cls = isActive ? " mini__bar--active" : view.sorted[idx] ? " mini__bar--sorted" : "";
                    return <span key={idx} className={`mini__bar${cls}`} style={{ height: `${v}%` }} />;
                })}
            </div>
            <div className="mini__bar-row">
                {label ? (
                    <span className="mini__label" aria-live="polite">
                        Now playing: <strong>{name}</strong>
                    </span>
                ) : (
                    <span />
                )}
                <button
                    type="button"
                    className="mini__toggle"
                    aria-pressed={playing}
                    aria-label={playing ? `Pause the ${name} animation` : `Play the ${name} animation`}
                    onClick={() => setChoice(!playing)}
                >
                    {playing ? "❚❚ Pause" : "▶ Play"}
                </button>
            </div>
        </div>
    );
}

/* ------------------------------ Sections ------------------------------ */

function Legend() {
    return (
        <ul className="about-legend" aria-label="What the bar colors mean">
            <li>
                <span className="about-legend__swatch about-legend__swatch--idle" /> Each bar is a number. Taller means bigger.
            </li>
            <li>
                <span className="about-legend__swatch about-legend__swatch--active" /> The pair being compared or moved right now.
            </li>
            <li>
                <span className="about-legend__swatch about-legend__swatch--sorted" /> In its final place.
            </li>
        </ul>
    );
}

function AlgoCard({ algo }: { algo: Algo }) {
    const info = INFO[algo];
    const only = useMemo(() => [algo], [algo]);
    return (
        <article className="algo-card" id={`sort-${algo}`}>
            <header className="algo-card__head">
                <h3>{ALGORITHMS[algo].label}</h3>
                <p className="algo-card__tagline">{info.tagline}</p>
            </header>
            <MiniSort algos={only} />
            <p className="algo-card__idea">{info.idea}</p>
            <ol className="algo-card__steps">
                {info.steps.map((s) => (
                    <li key={s}>{s}</li>
                ))}
            </ol>
            <ul className="chips" aria-label="Properties">
                <li className="chip">
                    Average <b>{info.avg}</b>
                </li>
                <li className="chip">
                    Worst <b>{info.worst}</b>
                </li>
                <li className="chip">
                    Memory <b>{info.space}</b>
                </li>
                <li className={`chip ${info.stable ? "chip--yes" : "chip--no"}`}>{info.stable ? "Stable" : "Not stable"}</li>
            </ul>
            <p className="algo-card__good">
                <b>Good for:</b> {info.goodFor}
            </p>
            <div className="algo-card__links">
                <Link className="btn-link" to={`/?algo=${algo}`}>
                    Watch it
                </Link>
                <Link className="btn-link btn-link--accent" to={`/challenge?algo=${algo}`}>
                    Race it
                </Link>
            </div>
        </article>
    );
}

function HeadToHead() {
    const [size, setSize] = useState<number>(64);
    const [shape, setShape] = useState<InputShape>("random");
    const [seed, setSeed] = useState(() => Math.floor(Math.random() * 2 ** 31));

    const input = useMemo(() => makeInput(shape, size, seededRandom(seed)), [shape, size, seed]);
    const results = useMemo(() => raceAll(input), [input]);
    const winner = results[0].ops.total;
    const max = results[results.length - 1].ops.total;

    const preview = useMemo(() => {
        const step = Math.max(1, Math.ceil(input.length / 96));
        return input.filter((_, i) => i % step === 0);
    }, [input]);

    return (
        <div className="race panel">
            <div className="race__controls">
                <fieldset className="seg">
                    <legend>Input</legend>
                    <div className="seg__options">
                        {INPUT_SHAPES.map((s) => (
                            <button
                                key={s.id}
                                type="button"
                                className="seg__btn"
                                aria-pressed={shape === s.id}
                                onClick={() => setShape(s.id)}
                            >
                                {s.label}
                            </button>
                        ))}
                    </div>
                </fieldset>
                <fieldset className="seg">
                    <legend>Values</legend>
                    <div className="seg__options">
                        {RACE_SIZES.map((n) => (
                            <button
                                key={n}
                                type="button"
                                className="seg__btn"
                                aria-pressed={size === n}
                                onClick={() => setSize(n)}
                            >
                                {n.toLocaleString("en-US")}
                            </button>
                        ))}
                    </div>
                </fieldset>
                <button type="button" className="race__shuffle" onClick={() => setSeed((s) => s + 1)}>
                    New numbers
                </button>
            </div>

            <div className="race__preview" aria-hidden="true">
                {preview.map((v, i) => (
                    <span key={i} style={{ height: `${v}%` }} />
                ))}
            </div>

            <ol className="race__results">
                {results.map(({ algo, ops }, idx) => {
                    const pct = Math.max(1.5, (ops.total / max) * 100);
                    const times = ops.total / winner;
                    return (
                        <li key={algo} className={`race__row${idx === 0 ? " race__row--win" : ""}`}>
                            <span className="race__name">
                                <span className="race__rank">{idx + 1}</span>
                                {ALGORITHMS[algo].label}
                            </span>
                            <span className="race__track">
                                <span className="race__fill" style={{ width: `${pct}%` }} />
                            </span>
                            <span className="race__total">
                                <b>{formatCount(ops.total)}</b> ops
                            </span>
                            <small className="race__detail">
                                {formatCount(ops.compares)} compares · {formatCount(ops.writes)} writes
                                {idx === 0 ? " · winner" : ` · ${times < 2 ? times.toFixed(2) : times < 10 ? times.toFixed(1) : Math.round(times)}× the winner`}
                            </small>
                        </li>
                    );
                })}
            </ol>
            <p className="race__note">{SHAPE_NOTES[shape]}</p>
        </div>
    );
}

function Growth() {
    return (
        <div className="panel table-wrap">
            <table className="data-table">
                <caption>Steps needed, and how long they take at a billion simple steps per second</caption>
                <thead>
                    <tr>
                        <th scope="col">Values (n)</th>
                        <th scope="col">n log n</th>
                        <th scope="col">n²</th>
                    </tr>
                </thead>
                <tbody>
                    {GROWTH_NS.map((n) => {
                        const fast = nLogN(n);
                        const slow = n * n;
                        return (
                            <tr key={n}>
                                <th scope="row">{n.toLocaleString("en-US")}</th>
                                <td>
                                    {formatCount(fast)} <small>{formatAtGigaOps(fast)}</small>
                                </td>
                                <td className={n >= 1_000_000 ? "data-table__ouch" : undefined}>
                                    {formatCount(slow)} <small>{formatAtGigaOps(slow)}</small>
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

function CheatSheet() {
    return (
        <div className="panel table-wrap">
            <table className="data-table data-table--cheat">
                <caption>Time and extra memory for the six sorts on this site</caption>
                <thead>
                    <tr>
                        <th scope="col">Algorithm</th>
                        <th scope="col">Best</th>
                        <th scope="col">Average</th>
                        <th scope="col">Worst</th>
                        <th scope="col">Memory</th>
                        <th scope="col">Stable</th>
                    </tr>
                </thead>
                <tbody>
                    {ALGO_ORDER.map((algo) => {
                        const i = INFO[algo];
                        const tone = (v: string) => (v === "O(n²)" ? "bad" : v === "O(n)" ? "great" : "good");
                        return (
                            <tr key={algo}>
                                <th scope="row">
                                    <a href={`#sort-${algo}`}>{ALGORITHMS[algo].label}</a>
                                </th>
                                <td data-tone={tone(i.best)}>{i.best}</td>
                                <td data-tone={tone(i.avg)}>{i.avg}</td>
                                <td data-tone={tone(i.worst)}>{i.worst}</td>
                                <td>{i.space}</td>
                                <td>{i.stable ? "Yes" : "No"}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
}

/* -------------------------------- Page -------------------------------- */

export default function About() {
    useEffect(() => {
        const prev = document.title;
        document.title = "About sorting · Sorting Visualizer";
        return () => {
            document.title = prev;
        };
    }, []);

    return (
        <main className="about">
            {/* Hero */}
            <section className="about-hero panel">
                <div className="about-hero__text">
                    <p className="kicker">About Sorting Visualizer</p>
                    <h1>
                        How computers put things <span className="hl">in order</span>
                    </h1>
                    <p className="lede">
                        Search results, price filters, leaderboards and database indexes all depend on sorting. This page explains
                        the six algorithms on this site, shows what each one is good at, and lets you test them against each other.
                    </p>
                    <div className="about-hero__ctas">
                        <Link className="btn-link btn-link--accent" to="/">
                            Open the visualizer
                        </Link>
                        <Link className="btn-link" to="/challenge">
                            Can you sort faster?
                        </Link>
                    </div>
                </div>
                <div className="about-hero__demo">
                    <MiniSort algos={ALGO_ORDER} bars={24} label />
                    <Legend />
                </div>
            </section>

            <nav className="about-toc" aria-label="On this page">
                {SECTIONS.map((s) => (
                    <a key={s.id} href={`#${s.id}`}>
                        {s.label}
                    </a>
                ))}
            </nav>

            {/* Algorithms */}
            <section className="about-section" id="algorithms" aria-labelledby="algorithms-title">
                <div className="about-section__head">
                    <h2 id="algorithms-title">Meet the six sorts</h2>
                    <p>
                        Each card runs the same code as the visualizer. <b>Stable</b> means equal values keep their original order,
                        which matters when you sort by one column and then another.
                    </p>
                </div>
                <div className="algo-grid">
                    {ALGO_ORDER.map((algo) => (
                        <AlgoCard key={algo} algo={algo} />
                    ))}
                </div>
            </section>

            {/* Head to head */}
            <section className="about-section" id="head-to-head" aria-labelledby="race-title">
                <div className="about-section__head">
                    <h2 id="race-title">Same input, six results</h2>
                    <p>
                        Every sort below gets the exact same numbers. We count the work each one does: every comparison, and every
                        value written into the list (a swap writes two). Change the input and watch the ranking change.
                    </p>
                </div>
                <HeadToHead />
            </section>

            {/* Big O */}
            <section className="about-section" id="big-o" aria-labelledby="bigo-title">
                <div className="about-section__head">
                    <h2 id="bigo-title">Why n log n beats n²</h2>
                    <p>
                        Big O describes how the work grows as the list grows. Double the list and an O(n²) sort does about four
                        times the work, while an O(n log n) sort does only a little more than twice as much. With ten values nobody
                        can tell the difference. With a million, it is the difference between a blink and a coffee break.
                    </p>
                </div>
                <Growth />
                <p className="fine">
                    No sort that only compares values can beat about n log₂ n comparisons in the worst case, so merge, quick and
                    heap sort are already as good as comparison sorting gets. Only the constant factors are left to win.
                </p>
            </section>

            {/* Cheat sheet */}
            <section className="about-section" id="cheat-sheet" aria-labelledby="cheat-title">
                <div className="about-section__head">
                    <h2 id="cheat-title">Cheat sheet</h2>
                    <p>Memory means extra space beyond the list itself.</p>
                </div>
                <CheatSheet />
            </section>

            {/* Which sort */}
            <section className="about-section" id="which-sort" aria-labelledby="which-title">
                <div className="about-section__head">
                    <h2 id="which-title">Which sort should I use?</h2>
                    <p>Start with the question that matches your data.</p>
                </div>
                <ul className="picks">
                    {PICKS.map((p) => (
                        <li key={p.q} className="pick">
                            <p className="pick__q">{p.q}</p>
                            <p className="pick__a">
                                <a href={`#sort-${p.algo}`}>{ALGORITHMS[p.algo].label}</a>
                            </p>
                            <p className="pick__why">{p.why}</p>
                        </li>
                    ))}
                </ul>

                <div className="wild panel">
                    <h3>What real languages actually do</h3>
                    <p>
                        Built-in sorts are hybrids of the algorithms on this page, picking whichever one suits each part of the data.
                    </p>
                    <dl className="wild__list">
                        {IN_THE_WILD.map((w) => (
                            <div key={w.where}>
                                <dt>{w.where}</dt>
                                <dd>{w.what}</dd>
                            </div>
                        ))}
                    </dl>
                </div>

                <div className="wild panel">
                    <h3>Sorting without comparing</h3>
                    <p>
                        If you know more about the values, such as small whole numbers, you can skip comparisons entirely and beat
                        n log n.
                    </p>
                    <dl className="wild__list">
                        <div>
                            <dt>Counting sort · O(n + k)</dt>
                            <dd>Count how many times each value appears, then write them out in order. k is the range of values.</dd>
                        </div>
                        <div>
                            <dt>Radix sort · O(d · (n + b))</dt>
                            <dd>Sort by one digit at a time, from the last digit to the first. d is the number of digits, b the base.</dd>
                        </div>
                        <div>
                            <dt>Bucket sort · O(n) on average</dt>
                            <dd>Drop values into evenly spaced buckets, sort each small bucket, and join them. Works best on evenly spread data.</dd>
                        </div>
                    </dl>
                </div>
            </section>

            {/* Project */}
            <section className="about-section" id="project" aria-labelledby="project-title">
                <div className="project panel">
                    <div>
                        <h2 id="project-title">About the project</h2>
                        <p>
                            I&apos;m Artyom Simitian. I built Sorting Visualizer to understand algorithms by watching them, not just
                            reading about them, and to sharpen my front-end skills along the way.
                        </p>
                        <p>
                            Under the hood, every algorithm is a generator that yields small steps: compare, swap, overwrite and mark
                            sorted. The page never peeks at the algorithm&apos;s own list. It replays those steps on the bars, so what you
                            see is exactly what the code did.
                        </p>
                        <ul className="chips" aria-label="Built with">
                            <li className="chip">React</li>
                            <li className="chip">TypeScript</li>
                            <li className="chip">Vite</li>
                            <li className="chip">Vitest</li>
                            <li className="chip">7 themes</li>
                        </ul>
                    </div>
                    <div className="project__links">
                        <a className="btn-link" href="https://github.com/ArtyomSimitian/sorting-visualizer" target="_blank" rel="noreferrer">
                            Source on GitHub
                        </a>
                        <Link className="btn-link btn-link--accent" to="/challenge">
                            Take the challenge
                        </Link>
                    </div>
                </div>
                <p className="copyright">Copyright &#169; 2026 Artyom Simitian. All Rights Reserved</p>
            </section>
        </main>
    );
}
