// Helpers for the About page: input shapes for the head-to-head comparison and
// an operation counter that runs an algorithm's step generator to the end.

import { ALGORITHMS } from "./algorithms";
import type { Algo, SortGen } from "./algorithms";

export const ALGO_ORDER: Algo[] = ["bubble", "insertion", "selection", "merge", "quick", "heap"];

export type InputShape = "random" | "nearly" | "reversed" | "few";

export const INPUT_SHAPES: { id: InputShape; label: string }[] = [
    { id: "random", label: "Random" },
    { id: "nearly", label: "Nearly sorted" },
    { id: "reversed", label: "Reversed" },
    { id: "few", label: "Few unique" },
];

export const RACE_SIZES = [16, 64, 256, 1024] as const;

export type OpCount = { compares: number; writes: number; total: number };

/** Integer in [lo, hi], drawn from `rand` (a function returning [0, 1)). */
function randInt(lo: number, hi: number, rand: () => number) {
    return lo + Math.floor(rand() * (hi - lo + 1));
}

/** Small deterministic PRNG (mulberry32) so a "shuffle" can be replayed and tested. */
export function seededRandom(seed: number): () => number {
    let t = seed >>> 0;
    return () => {
        t = (t + 0x6d2b79f5) >>> 0;
        let r = Math.imul(t ^ (t >>> 15), 1 | t);
        r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
        return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
}

/** Build an input of `n` values (5..99, the visualizer's range) with the given shape. */
export function makeInput(shape: InputShape, n: number, rand: () => number = Math.random): number[] {
    const random = () => Array.from({ length: n }, () => randInt(5, 99, rand));
    const ascending = () => random().sort((x, y) => x - y);

    switch (shape) {
        case "random":
            return random();
        case "reversed":
            return ascending().reverse();
        case "nearly": {
            // Sorted, then a handful of short-range swaps (about 1 in 20 positions).
            const a = ascending();
            const swaps = Math.max(1, Math.round(n / 20));
            for (let s = 0; s < swaps && n > 1; s++) {
                const i = randInt(0, n - 2, rand);
                const j = Math.min(n - 1, i + randInt(1, 3, rand));
                [a[i], a[j]] = [a[j], a[i]];
            }
            return a;
        }
        case "few": {
            // Only four distinct heights.
            const levels = [20, 45, 70, 95];
            return Array.from({ length: n }, () => levels[randInt(0, 3, rand)]);
        }
    }
}

/**
 * Run a step generator to completion and count its work.
 * A swap writes two array slots and an overwrite writes one, so every
 * algorithm (including merge sort, which never swaps) is counted the same way.
 */
export function countOps(gen: SortGen, input: number[]): OpCount {
    let compares = 0;
    let writes = 0;
    for (const step of gen(input)) {
        if (step.type === "compare") compares++;
        else if (step.type === "swap") writes += 2;
        else if (step.type === "overwrite") writes++;
    }
    return { compares, writes, total: compares + writes };
}

/** Count every algorithm on the same input, cheapest first (ties keep ALGO_ORDER). */
export function raceAll(input: number[]): { algo: Algo; ops: OpCount }[] {
    return ALGO_ORDER.map((algo) => ({ algo, ops: countOps(ALGORITHMS[algo].gen, input) })).sort(
        (a, b) => a.ops.total - b.ops.total
    );
}

/** n·log2(n), with log2(1) = 0 and n <= 0 treated as 0. */
export function nLogN(n: number) {
    return n <= 1 ? 0 : n * Math.log2(n);
}

/** Human-readable duration for a number of simple steps at one billion steps per second. */
export function formatAtGigaOps(ops: number): string {
    const s = ops / 1e9;
    if (s < 1e-6) return `${Math.max(1, Math.round(s * 1e9))} ns`;
    if (s < 1e-3) return `${Math.round(s * 1e6)} µs`;
    if (s < 1) return `${Math.round(s * 1e3)} ms`;
    if (s < 60) return `${Math.round(s)} s`;
    if (s < 3600) return `${Math.round(s / 60)} min`;
    if (s < 86400 * 2) return `${Math.round(s / 3600)} h`;
    if (s < 86400 * 365 * 2) return `${Math.round(s / 86400)} days`;
    return `${Math.round(s / (86400 * 365))} years`;
}

/** Compact number for tables: 1,234 / 12.3K / 4.5M / 1.0T. */
export function formatCount(v: number): string {
    const r = Math.round(v);
    if (r < 10_000) return r.toLocaleString("en-US");
    const units: [number, string][] = [
        [1e12, "T"],
        [1e9, "B"],
        [1e6, "M"],
        [1e3, "K"],
    ];
    for (const [size, suffix] of units) {
        if (r >= size) {
            const x = r / size;
            return `${x >= 100 ? Math.round(x) : x.toFixed(1).replace(/\.0$/, "")}${suffix}`;
        }
    }
    return String(r);
}
