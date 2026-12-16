import { describe, expect, it } from "vitest";
import { ALGORITHMS } from "./algorithms";
import type { Algo } from "./algorithms";
import {
    CHALLENGE_SIZES,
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
} from "./challenge";

describe("challengeArray", () => {
    it.each(CHALLENGE_SIZES)("makes %i distinct, unsorted heights", (n) => {
        for (let t = 0; t < 50; t++) {
            const a = challengeArray(n);
            expect(a).toHaveLength(n);
            expect(new Set(a).size).toBe(n);
            expect(isSortedAsc(a)).toBe(false);
            for (const v of a) {
                expect(v).toBeGreaterThanOrEqual(12);
                expect(v).toBeLessThanOrEqual(100);
            }
        }
    });

    it("uses the same set of heights every time for a given size", () => {
        const sorted = (a: number[]) => a.slice().sort((x, y) => x - y);
        expect(sorted(challengeArray(8))).toEqual(sorted(challengeArray(8)));
    });
});

describe("moves", () => {
    it("moveItem takes an item out and inserts it elsewhere", () => {
        expect(moveItem([1, 2, 3, 4], 0, 2)).toEqual([2, 3, 1, 4]);
        expect(moveItem([1, 2, 3, 4], 3, 0)).toEqual([4, 1, 2, 3]);
        expect(moveItem([1, 2, 3], 1, 1)).toEqual([1, 2, 3]);
    });

    it("swapItems swaps two positions without touching the input", () => {
        const a = [1, 2, 3];
        expect(swapItems(a, 0, 2)).toEqual([3, 2, 1]);
        expect(a).toEqual([1, 2, 3]);
    });
});

describe("algorithm side of the race", () => {
    it.each(Object.keys(ALGORITHMS) as Algo[])("%s steps replay into a sorted array", (algo) => {
        const arr = challengeArray(10);
        const steps = recordSteps(algo, arr);
        const replay = arr.slice();
        for (const s of steps) {
            if (s.type === "swap") [replay[s.i], replay[s.j]] = [replay[s.j], replay[s.i]];
            if (s.type === "overwrite") replay[s.i] = s.value;
        }
        expect(isSortedAsc(replay)).toBe(true);
        expect(countTimedSteps(steps)).toBe(steps.filter((s) => s.type !== "markSorted").length);
        expect(countTimedSteps(steps)).toBeGreaterThan(0);
    });
});

describe("settings parsing", () => {
    it("accepts only known values", () => {
        expect(isAlgo("merge")).toBe(true);
        expect(isAlgo("toString")).toBe(false);
        expect(isAlgo(null)).toBe(false);
        expect(isChallengeSize(8)).toBe(true);
        expect(isChallengeSize(200)).toBe(false);
        expect(isDifficulty("hard")).toBe(true);
        expect(isDifficulty("constructor")).toBe(false);
    });
});

describe("display helpers", () => {
    it("formats milliseconds as seconds", () => {
        expect(formatSeconds(9750)).toBe("9.75s");
        expect(formatSeconds(-5)).toBe("0.00s");
    });

    it("keys best times by algorithm, size and level", () => {
        expect(bestTimeKey("merge", 8, "medium")).toBe("sv-challenge-best:merge:8:medium");
    });
});
