// src/algorithms.ts
// Sorting algorithms written as step generators. Each algorithm sorts its own
// copy of the input and yields the steps the visualizer replays on screen.

/* ----------------------------- Types ----------------------------- */

export type Step =
    | { type: "compare"; i: number; j: number }
    | { type: "swap"; i: number; j: number }
    | { type: "overwrite"; i: number; value: number }
    | { type: "markSorted"; index: number };

export type Algo = "bubble" | "insertion" | "selection" | "merge" | "quick" | "heap";
export type SortGen = (arr: number[]) => Generator<Step, void, void>;

/* --------------------------- Algorithms -------------------------- */

export function* bubbleSortSteps(arr: number[]): Generator<Step, void, void> {
    const a = arr.slice();
    const n = a.length;
    if (n === 0) return;

    for (let end = n - 1; end > 0; end--) {
        let swapped = false;

        for (let i = 0; i < end; i++) {
            yield { type: "compare", i, j: i + 1 };
            if (a[i] > a[i + 1]) {
                swapped = true;
                [a[i], a[i + 1]] = [a[i + 1], a[i]];
                yield { type: "swap", i, j: i + 1 };
            }
        }

        yield { type: "markSorted", index: end };

        // Early exit if already sorted
        if (!swapped) {
            for (let k = end - 1; k >= 0; k--) yield { type: "markSorted", index: k };
            return;
        }
    }

    yield { type: "markSorted", index: 0 };
}

export function* insertionSortSteps(arr: number[]): Generator<Step, void, void> {
    const a = arr.slice();
    const n = a.length;
    if (n === 0) return;

    // Grow a sorted prefix: take the next value and swap it left
    // until the value before it is no larger.
    for (let i = 1; i < n; i++) {
        for (let j = i; j > 0; j--) {
            yield { type: "compare", i: j - 1, j };
            if (a[j - 1] <= a[j]) break;
            [a[j - 1], a[j]] = [a[j], a[j - 1]];
            yield { type: "swap", i: j - 1, j };
        }
    }

    // A value can still move until the last pass, so mark bars sorted at the end.
    for (let k = 0; k < n; k++) yield { type: "markSorted", index: k };
}

export function* selectionSortSteps(arr: number[]): Generator<Step, void, void> {
    const a = arr.slice();
    const n = a.length;
    if (n === 0) return;

    // Each pass finds the smallest value in the unsorted part and swaps it
    // to the front. That front position is then final.
    for (let i = 0; i < n - 1; i++) {
        let min = i;
        for (let j = i + 1; j < n; j++) {
            yield { type: "compare", i: min, j };
            if (a[j] < a[min]) min = j;
        }

        if (min !== i) {
            [a[i], a[min]] = [a[min], a[i]];
            yield { type: "swap", i, j: min };
        }

        yield { type: "markSorted", index: i };
    }

    yield { type: "markSorted", index: n - 1 };
}

export function* mergeSortSteps(arr: number[]): Generator<Step, void, void> {
    const a = arr.slice();
    const aux = new Array<number>(a.length);

    function* sort(lo: number, hi: number): Generator<Step, void, void> {
        if (hi - lo <= 1) return;
        const mid = lo + ((hi - lo) >> 1);
        yield* sort(lo, mid);
        yield* sort(mid, hi);
        yield* merge(lo, mid, hi);
    }

    function* merge(lo: number, mid: number, hi: number): Generator<Step, void, void> {
        for (let k = lo; k < hi; k++) aux[k] = a[k];

        let i = lo;
        let j = mid;

        for (let k = lo; k < hi; k++) {
            if (i >= mid) {
                a[k] = aux[j];
                yield { type: "overwrite", i: k, value: aux[j] };
                j++;
            } else if (j >= hi) {
                a[k] = aux[i];
                yield { type: "overwrite", i: k, value: aux[i] };
                i++;
            } else {
                yield { type: "compare", i, j };
                if (aux[j] < aux[i]) {
                    a[k] = aux[j];
                    yield { type: "overwrite", i: k, value: aux[j] };
                    j++;
                } else {
                    a[k] = aux[i];
                    yield { type: "overwrite", i: k, value: aux[i] };
                    i++;
                }
            }
        }
    }

    yield* sort(0, a.length);

    for (let idx = 0; idx < a.length; idx++) yield { type: "markSorted", index: idx };
}

export function* quickSortSteps(arr: number[]): Generator<Step, void, void> {
    const a = arr.slice();
    const sorted = new Array<boolean>(a.length).fill(false);

    function* sort(lo: number, hi: number): Generator<Step, void, void> {
        if (lo > hi) return;

        if (lo === hi) {
            if (!sorted[lo]) {
                sorted[lo] = true;
                yield { type: "markSorted", index: lo };
            }
            return;
        }

        const p = yield* partition(lo, hi);

        if (!sorted[p]) {
            sorted[p] = true;
            yield { type: "markSorted", index: p };
        }

        yield* sort(lo, p - 1);
        yield* sort(p + 1, hi);
    }

    function* partition(lo: number, hi: number): Generator<Step, number, void> {
        const pivotIndex = lo + ((hi - lo) >> 1);
        if (pivotIndex !== hi) {
            [a[pivotIndex], a[hi]] = [a[hi], a[pivotIndex]];
            yield { type: "swap", i: pivotIndex, j: hi };
        }

        const pivot = a[hi];
        let i = lo;

        for (let j = lo; j < hi; j++) {
            yield { type: "compare", i: j, j: hi };
            if (a[j] < pivot) {
                if (i !== j) {
                    [a[i], a[j]] = [a[j], a[i]];
                    yield { type: "swap", i, j };
                }
                i++;
            }
        }

        if (i !== hi) {
            [a[i], a[hi]] = [a[hi], a[i]];
            yield { type: "swap", i, j: hi };
        }

        return i;
    }

    yield* sort(0, a.length - 1);

    for (let idx = 0; idx < a.length; idx++) {
        if (!sorted[idx]) yield { type: "markSorted", index: idx };
    }
}

export function* heapSortSteps(arr: number[]): Generator<Step, void, void> {
    const a = arr.slice();
    const n = a.length;
    if (n === 0) return;

    // Move the value at `root` down until both children are no larger.
    // Only the first `size` positions belong to the heap.
    function* siftDown(root: number, size: number): Generator<Step, void, void> {
        while (true) {
            const left = 2 * root + 1;
            if (left >= size) return;

            let largest = root;
            yield { type: "compare", i: largest, j: left };
            if (a[left] > a[largest]) largest = left;

            const right = left + 1;
            if (right < size) {
                yield { type: "compare", i: largest, j: right };
                if (a[right] > a[largest]) largest = right;
            }

            if (largest === root) return;
            [a[root], a[largest]] = [a[largest], a[root]];
            yield { type: "swap", i: root, j: largest };
            root = largest;
        }
    }

    // Build a max-heap: sift down every parent, starting from the last one.
    for (let i = (n >> 1) - 1; i >= 0; i--) yield* siftDown(i, n);

    // Swap the largest value (the root) to the end of the heap. That position
    // is then final, so the heap shrinks by one and the new root sifts down.
    for (let end = n - 1; end > 0; end--) {
        [a[0], a[end]] = [a[end], a[0]];
        yield { type: "swap", i: 0, j: end };
        yield { type: "markSorted", index: end };
        yield* siftDown(0, end);
    }

    yield { type: "markSorted", index: 0 };
}

/**
 * Optimization: collapse runs of compares to the latest compare
 * before a real action step. Huge step-count reduction.
 * Pass `onCompare` to record the exact pre-coalesced compare count
 * as each collapsed compare step is yielded.
 */
export function* coalesceCompareSteps(
    src: Generator<Step, void, void>,
    onCompare?: (count: number) => void
): Generator<Step, void, void> {
    let pending: Step | null = null;
    let pendingCount = 0;

    while (true) {
        const r = src.next();
        if (r.done) {
            if (pending) {
                onCompare?.(pendingCount);
                yield pending;
            }
            return;
        }

        const step = r.value;
        if (step.type === "compare") {
            pending = step;
            pendingCount++;
            continue;
        }

        if (pending) {
            onCompare?.(pendingCount);
            yield pending;
            pending = null;
            pendingCount = 0;
        }

        yield step;
    }
}

export const ALGORITHMS: Record<Algo, { label: string; gen: SortGen; time: string; space: string }> = {
    bubble: {
        label: "Bubble Sort",
        gen: bubbleSortSteps,
        time: "Time: O(n²) average/worst, O(n) best (already sorted)",
        space: "Space: O(1)",
    },
    insertion: {
        label: "Insertion Sort",
        gen: insertionSortSteps,
        time: "Time: O(n²) average/worst, O(n) best (already sorted)",
        space: "Space: O(1)",
    },
    selection: {
        label: "Selection Sort",
        gen: selectionSortSteps,
        time: "Time: O(n²) best/avg/worst",
        space: "Space: O(1)",
    },
    merge: {
        label: "Merge Sort",
        gen: mergeSortSteps,
        time: "Time: O(n log(n)) best/avg/worst",
        space: "Space: O(n) (auxiliary array)",
    },
    quick: {
        label: "Quick Sort",
        gen: quickSortSteps,
        time: "Time: O(n log(n)) best/avg, O(n²) worst",
        space: "Space: O(log(n))",
    },
    heap: {
        label: "Heap Sort",
        gen: heapSortSteps,
        time: "Time: O(n log(n)) best/avg/worst",
        space: "Space: O(1)",
    },
};

export function randomArray(n: number) {
    return Array.from({ length: n }, () => Math.floor(5 + Math.random() * 95));
}
