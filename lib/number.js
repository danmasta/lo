import { isNumber } from './types.js';

// Round to arbitrary decimal place (without converting to string)
// Returns number
// Note: Prevents FP scale-and-round failures (Math.round, toFixed)
// Note: Supports negative numbers
// Note: FP-safe rounding while the scaled value (num * 10^dec) stays below ~2^51 (2.25e15)
// Above that, fall back to Math.round
// Note: Higher dec lowers the safe num ceiling (~3.32 bits per decimal place)
export function round (num, dec=0) {
    let x = Math.pow(10, dec);
    let y = num * x;
    if (!Number.isFinite(y)) {
        return num;
    }
    // Note: Epsilon nudge only compensates FP error while under (y < 2^51), fall back
    if (Math.abs(y) >= 2 ** 51) {
        return Math.round(y) / x;
    }
    return Math.round(y * (1 + Number.EPSILON)) / x;
}

// Return an array of numbers from start up to end
// Opts: { step, inclusive }
// Note: With one argument it is used as end, and start is 0
// Note: End is exclusive unless inclusive is set
// Note: Counts down when start is greater than end
// Note: A number as the last argument is used as step
export function range (start=0, end, opts) {
    if (end === undefined) {
        [start, end] = [0, start];
    }
    if (isNumber(opts)) {
        opts = { step: opts };
    }
    let { step, inclusive=false } = opts ?? {};
    step ??= start <= end ? 1 : -1;
    if (step === 0) {
        throw new RangeError('Step can not be 0');
    }
    let len = Math.max(Math.ceil((end - start) / step), 0);
    if (inclusive && start + len * step === end) {
        len++;
    }
    return Array.from({ length: len }, (_, i) => start + i * step);
}
