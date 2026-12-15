import { describe, expect, it } from "vitest";
import { ALGORITHMS, coalesceCompareSteps, randomArray } from "./algorithms";
import type { Algo, Step } from "./algorithms";

/**
 * Replays a step stream on a copy of the input, the same way the visualizer
 * updates its bars. The UI never sees the algorithm's internal array, so the
 * steps alone have to be enough to end up with a sorted array.
 */
function replay(input: number[], steps: Iterable<Step>) {
    const values = input.slice();
    const markedSorted = new Array<boolean>(input.length).fill(false);
    const inRange = (idx: number) => Number.isInteger(idx) && idx >= 0 && idx < values.length;

    for (const step of steps) {
        switch (step.type) {
            case "compare":
                expect(inRange(step.i) && inRange(step.j), `compare ${step.i},${step.j} out of range`).toBe(true);
                break;
            case "swap":
                expect(inRange(step.i) && inRange(step.j), `swap ${step.i},${step.j} out of range`).toBe(true);
                [values[step.i], values[step.j]] = [values[step.j], values[step.i]];
                break;
            case "overwrite":
                expect(inRange(step.i), `overwrite ${step.i} out of range`).toBe(true);
                values[step.i] = step.value;
                break;
            case "markSorted":
                expect(inRange(step.index), `markSorted ${step.index} out of range`).toBe(true);
                markedSorted[step.index] = true;
                break;
        }
    }

    return { values, markedSorted };
}

const numericSort = (arr: number[]) => arr.slice().sort((x, y) => x - y);

const FIXED_CASES: Record<string, number[]> = {
    empty: [],
    "single value": [42],
    "two values": [9, 3],
    "already sorted": [5, 10, 15, 20, 25, 30],
    reversed: [30, 25, 20, 15, 10, 5],
    "all equal": [7, 7, 7, 7, 7],
    "many duplicates": [3, 1, 3, 2, 1, 3, 2, 2, 1],
};

const algos = Object.keys(ALGORITHMS) as Algo[];

describe.each(algos)("%s sort", (algo) => {
    const { gen } = ALGORITHMS[algo];

    it.each(Object.entries(FIXED_CASES))("sorts %s input", (_name, input) => {
        const { values, markedSorted } = replay(input, gen(input));
        expect(values).toEqual(numericSort(input));
        expect(markedSorted.every(Boolean)).toBe(true);
    });

    it("sorts random arrays of every size the UI allows", () => {
        for (let n = 5; n <= 150; n += 5) {
            const input = randomArray(n);
            const { values, markedSorted } = replay(input, gen(input));
            expect(values).toEqual(numericSort(input));
            expect(markedSorted.every(Boolean)).toBe(true);
        }
    });

    it("does not change the array passed in", () => {
        const input = [4, 2, 5, 1, 3];
        const copy = input.slice();
        Array.from(gen(input));
        expect(input).toEqual(copy);
    });

    it("gives the same result after compare steps are coalesced", () => {
        for (let trial = 0; trial < 20; trial++) {
            const input = randomArray(40);
            const { values } = replay(input, coalesceCompareSteps(gen(input)));
            expect(values).toEqual(numericSort(input));
        }
    });
    it("reports exact raw comparison counts when coalescing", () => {
        const input = randomArray(30);
        const rawCompares = [...gen(input)].filter((s) => s.type === "compare").length;
        let reportedCompares = 0;
        for (const step of coalesceCompareSteps(gen(input), (count) => {
            reportedCompares += count;
        })) {
            void step;
        }
        expect(reportedCompares).toBe(rawCompares);
    });
});

describe("coalesceCompareSteps", () => {
    it("keeps only the last compare before each action step", () => {
        function* steps(): Generator<Step, void, void> {
            yield { type: "compare", i: 0, j: 1 };
            yield { type: "compare", i: 1, j: 2 };
            yield { type: "swap", i: 1, j: 2 };
            yield { type: "compare", i: 2, j: 3 };
        }

        const counts: number[] = [];
        expect([...coalesceCompareSteps(steps(), (count) => counts.push(count))]).toEqual([
            { type: "compare", i: 1, j: 2 },
            { type: "swap", i: 1, j: 2 },
            { type: "compare", i: 2, j: 3 },
        ]);
        expect(counts).toEqual([2, 1]);
    });
});

describe("randomArray", () => {
    it("returns n integers between 5 and 99", () => {
        const arr = randomArray(500);
        expect(arr).toHaveLength(500);
        for (const v of arr) {
            expect(Number.isInteger(v)).toBe(true);
            expect(v).toBeGreaterThanOrEqual(5);
            expect(v).toBeLessThanOrEqual(99);
        }
    });
});
