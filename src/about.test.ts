import { describe, expect, it } from "vitest";
import { ALGORITHMS } from "./algorithms";
import {
    ALGO_ORDER,
    INPUT_SHAPES,
    countOps,
    formatAtGigaOps,
    formatCount,
    makeInput,
    nLogN,
    raceAll,
    seededRandom,
} from "./about";

const isSorted = (a: number[]) => a.every((v, i) => i === 0 || a[i - 1] <= v);

describe("makeInput", () => {
    it.each(INPUT_SHAPES.map((s) => s.id))("makes %s inputs of the requested size in range", (shape) => {
        for (const n of [1, 2, 16, 64, 1024]) {
            const a = makeInput(shape, n, seededRandom(n));
            expect(a).toHaveLength(n);
            for (const v of a) {
                expect(Number.isInteger(v)).toBe(true);
                expect(v).toBeGreaterThanOrEqual(5);
                expect(v).toBeLessThanOrEqual(99);
            }
        }
    });

    it("gives each shape its character", () => {
        const rand = seededRandom(42);
        const reversed = makeInput("reversed", 200, rand);
        expect(isSorted(reversed.slice().reverse())).toBe(true);

        const few = makeInput("few", 200, rand);
        expect(new Set(few).size).toBeLessThanOrEqual(4);

        const nearly = makeInput("nearly", 200, rand);
        const outOfPlace = nearly.filter((v, i) => i > 0 && nearly[i - 1] > v).length;
        expect(outOfPlace).toBeGreaterThan(0);
        expect(outOfPlace).toBeLessThanOrEqual(20);
    });

    it("is repeatable with the same seed", () => {
        expect(makeInput("random", 50, seededRandom(7))).toEqual(makeInput("random", 50, seededRandom(7)));
    });
});

describe("countOps", () => {
    it("counts compares, two writes per swap and one per overwrite", () => {
        // Bubble sort on [2, 1]: one compare, one swap.
        expect(countOps(ALGORITHMS.bubble.gen, [2, 1])).toEqual({ compares: 1, writes: 2, total: 3 });
        // Already sorted: one compare, nothing written.
        expect(countOps(ALGORITHMS.bubble.gen, [1, 2])).toEqual({ compares: 1, writes: 0, total: 1 });
        // Merge sort writes every value back once per merge level.
        expect(countOps(ALGORITHMS.merge.gen, [2, 1]).writes).toBe(2);
    });

    it("does not change the input", () => {
        const input = makeInput("random", 64, seededRandom(3));
        const copy = input.slice();
        for (const algo of ALGO_ORDER) countOps(ALGORITHMS[algo].gen, input);
        expect(input).toEqual(copy);
    });
});

describe("raceAll", () => {
    it("ranks all six algorithms, cheapest first", () => {
        const r = raceAll(makeInput("random", 256, seededRandom(1)));
        expect(r.map((x) => x.algo).sort()).toEqual(ALGO_ORDER.slice().sort());
        for (let i = 1; i < r.length; i++) expect(r[i - 1].ops.total).toBeLessThanOrEqual(r[i].ops.total);
    });

    it("lets insertion sort win on nearly sorted input (what the page claims)", () => {
        for (let seed = 1; seed <= 10; seed++) {
            expect(raceAll(makeInput("nearly", 256, seededRandom(seed)))[0].algo).toBe("insertion");
        }
    });

    it("puts an O(n log n) sort first on large random input", () => {
        const first = raceAll(makeInput("random", 1024, seededRandom(5)))[0].algo;
        expect(["merge", "quick", "heap"]).toContain(first);
    });

    it("shows quick sort slowing down with few unique values", () => {
        const r = raceAll(makeInput("few", 1024, seededRandom(9)));
        const total = (a: string) => r.find((x) => x.algo === a)!.ops.total;
        expect(total("quick")).toBeGreaterThan(total("merge") * 3);
    });
});

describe("formatting", () => {
    it("computes n log n", () => {
        expect(nLogN(0)).toBe(0);
        expect(nLogN(1)).toBe(0);
        expect(nLogN(8)).toBe(24);
    });

    it("formats counts", () => {
        expect(formatCount(33.2)).toBe("33");
        expect(formatCount(9_966)).toBe("9,966");
        expect(formatCount(132_877)).toBe("133K");
        expect(formatCount(19_931_569)).toBe("19.9M");
        expect(formatCount(1e12)).toBe("1T");
    });

    it("formats durations at a billion steps per second", () => {
        expect(formatAtGigaOps(33)).toBe("33 ns");
        expect(formatAtGigaOps(10_000)).toBe("10 µs");
        expect(formatAtGigaOps(19_931_569)).toBe("20 ms");
        expect(formatAtGigaOps(1e12)).toBe("17 min");
    });
});
