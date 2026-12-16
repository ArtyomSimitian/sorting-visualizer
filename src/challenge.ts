// Pure helpers for the "Can you sort faster?" challenge.
// The page itself lives in src/pages/Challenge.tsx.

import { ALGORITHMS } from "./algorithms";
import type { Algo, Step } from "./algorithms";

/* --------------------------- Settings --------------------------- */

/** Bar counts the player can pick. Small on purpose: every bar is a drag. */
export const CHALLENGE_SIZES = [5, 8, 10, 15] as const;
export type ChallengeSize = (typeof CHALLENGE_SIZES)[number];
export const DEFAULT_SIZE: ChallengeSize = 8;

/**
 * Speed caps for the algorithm. Every compare, swap and write costs one
 * step; marking a bar as sorted is free. A person needs roughly one to two
 * seconds per drag, so Medium (250 ms a step) makes 8 bars a close race.
 */
export const DIFFICULTIES = {
    easy: { label: "Easy", stepMs: 400 },
    medium: { label: "Medium", stepMs: 250 },
    hard: { label: "Hard", stepMs: 150 },
    impossible: { label: "Impossible", stepMs: 5 },
} as const;
export type Difficulty = keyof typeof DIFFICULTIES;
export const DEFAULT_DIFFICULTY: Difficulty = "medium";

export function isAlgo(value: string | null): value is Algo {
    return value != null && Object.prototype.hasOwnProperty.call(ALGORITHMS, value);
}

export function isChallengeSize(value: number): value is ChallengeSize {
    return (CHALLENGE_SIZES as readonly number[]).includes(value);
}

export function isDifficulty(value: string | null): value is Difficulty {
    return value != null && Object.prototype.hasOwnProperty.call(DIFFICULTIES, value);
}

/* ---------------------------- Arrays ---------------------------- */

/**
 * `n` distinct heights spread evenly from 12% to 100%, shuffled so the
 * result is never already sorted. Distinct values mean exactly one correct
 * order and bars that are easy to tell apart by eye.
 */
export function challengeArray(n: number, rng: () => number = Math.random): number[] {
    const values = Array.from({ length: n }, (_, i) =>
        n === 1 ? 100 : Math.round(12 + (i * 88) / (n - 1))
    );
    if (n < 2) return values;

    do {
        for (let i = values.length - 1; i > 0; i--) {
            const j = Math.floor(rng() * (i + 1));
            [values[i], values[j]] = [values[j], values[i]];
        }
    } while (isSortedAsc(values));

    return values;
}

export function isSortedAsc(a: readonly number[]): boolean {
    for (let i = 1; i < a.length; i++) if (a[i - 1] > a[i]) return false;
    return true;
}

/** Take the item at `from` out and insert it at `to` (a drag-and-drop move). */
export function moveItem<T>(a: readonly T[], from: number, to: number): T[] {
    const next = a.slice();
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    return next;
}

export function swapItems<T>(a: readonly T[], i: number, j: number): T[] {
    const next = a.slice();
    [next[i], next[j]] = [next[j], next[i]];
    return next;
}

/* ------------------------- Algorithm side ------------------------ */

/** Every step the algorithm takes on `arr`, in order. */
export function recordSteps(algo: Algo, arr: readonly number[]): Step[] {
    return Array.from(ALGORITHMS[algo].gen(arr.slice()));
}

/** Steps that cost time. Marking a bar as sorted is free. */
export function countTimedSteps(steps: readonly Step[]): number {
    let count = 0;
    for (const s of steps) if (s.type !== "markSorted") count++;
    return count;
}

/* --------------------------- Display ---------------------------- */

export function formatSeconds(ms: number): string {
    return `${(Math.max(0, ms) / 1000).toFixed(2)}s`;
}

export function bestTimeKey(algo: Algo, n: number, difficulty: Difficulty): string {
    return `sv-challenge-best:${algo}:${n}:${difficulty}`;
}
