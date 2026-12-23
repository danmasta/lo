import { addType, SYMBOLS } from './constants.js';
import { GlobError } from './errors.js';
import { each, flatMap, map } from './iterate.js';
import { range } from './number.js';
import { isObject, isString, toArray } from './types.js';
import { defaults, escapeGlob, escapeRegExp } from './util.js';

const GLOBSTAR = SYMBOLS.globstar;
const MAX_RANGE = 10000;

// Match modes
// Exact: path matches the pattern
// Partial: a path below this one could match
// Prefix: path or one of its parents matches
const MODE = {
    EXACT: 0,
    PARTIAL: 1,
    PREFIX: 2
};

// Return index of the closing bracket for a class starting at i, or -1
// Note: A class can't span a path separator
function closeBracket (str, i) {
    let j = i + 1;
    if (str[j] === '!' || str[j] === '^') {
        j++;
    }
    if (str[j] === ']') {
        j++;
    }
    for (; j < str.length; j++) {
        if (str[j] === '\\') {
            j++;
        } else if (str[j] === '/') {
            return -1;
        } else if (str[j] === ']') {
            return j;
        }
    }
    return -1;
}

// Expand a brace range body like 1..5 or a..e
function braceRange (body) {
    let match = /^(-?\d+)\.\.(-?\d+)$/.exec(body) || /^([a-z])\.\.([a-z])$/.exec(body) || /^([A-Z])\.\.([A-Z])$/.exec(body);
    if (!match) {
        return;
    }
    let num = /\d/.test(match[1]);
    let from = num ? +match[1] : match[1].charCodeAt(0);
    let to = num ? +match[2] : match[2].charCodeAt(0);
    if (Math.abs(to - from) >= MAX_RANGE) {
        throw new GlobError('Brace range too large: {%s}', body);
    }
    return map(range(from, to, { inclusive: true }), n => {
        return num ? String(n) : String.fromCharCode(n);
    });
}

// Expand braces into a list of patterns
// Note: Unbalanced braces and single item braces are kept as literals
export function expandBraces (str, from=0) {
    let depth = 0, start = -1, last = 0, parts = [];
    for (let i = from; i < str.length; i++) {
        let c = str[i];
        if (c === '\\') {
            i++;
        } else if (c === '[') {
            let end = closeBracket(str, i);
            if (end > -1) {
                i = end;
            }
        } else if (c === '{') {
            if (depth++ === 0) {
                start = i;
                last = i + 1;
                parts = [];
            }
        } else if (c === ',' && depth === 1) {
            parts.push(str.slice(last, i));
            last = i + 1;
        } else if (c === '}' && depth > 0 && --depth === 0) {
            parts.push(str.slice(last, i));
            let pre = str.slice(0, start);
            let post = str.slice(i + 1);
            if (parts.length === 1) {
                parts = braceRange(parts[0]);
                if (!parts) {
                    return expandBraces(str, start + 1);
                }
            }
            return flatMap(parts, part => expandBraces(pre + part + post, start));
        }
    }
    return depth > 0 ? expandBraces(str, start + 1) : [str];
}

// Convert a bracket class body to regex source
function charClass (body) {
    if (body.includes('[:')) {
        throw new GlobError('Posix classes are not supported: [%s]', body);
    }
    let neg = body[0] === '!' || body[0] === '^';
    let src = '';
    for (let i = neg ? 1 : 0; i < body.length; i++) {
        let c = body[i];
        if (c === '\\' && i < body.length - 1) {
            c = body[++i];
            src += /[\\\][^-]/.test(c) ? '\\' + c : c;
        } else {
            src += /[\\\][^]/.test(c) ? '\\' + c : c;
        }
    }
    return '[' + (neg ? '^' : '') + src + ']';
}

// Compile a path segment to a literal string, regex, or globstar
function compile (seg, { dot, nocase }) {
    if (seg === '**') {
        return GLOBSTAR;
    }
    let src = '', lit = '', glob = false, prev = '';
    for (let i = 0; i < seg.length; i++) {
        let c = seg[i], end;
        if (c === '\\' && i < seg.length - 1) {
            c = seg[++i];
            src += escapeRegExp(c);
            lit += c;
            prev = '';
            continue;
        }
        if (c === '(' && prev && '?*+@!'.includes(prev)) {
            throw new GlobError('Extglobs are not supported: %s', seg);
        }
        if (c === '*') {
            while (seg[i + 1] === '*') {
                i++;
            }
            src += '[^/]*';
            glob = true;
        } else if (c === '?') {
            src += '[^/]';
            glob = true;
        } else if (c === '[' && (end = closeBracket(seg, i)) > -1) {
            src += charClass(seg.slice(i + 1, end));
            i = end;
            glob = true;
        } else {
            src += escapeRegExp(c);
            lit += c;
        }
        prev = c;
    }
    if (!glob) {
        return lit;
    }
    // Note: Wildcards only match a leading dot when dot is enabled
    let guard = dot || seg[0] === '.' || seg.startsWith('\\.') ? '' : '(?!\\.)';
    try {
        return new RegExp('^' + guard + src + '$', nocase ? 'i' : '');
    } catch (err) {
        throw new GlobError('Invalid pattern: %s (%s)', seg, err.message);
    }
}

// Split a path or pattern into segments
// Note: Only filters when there are empty or dot segments to drop
function split (str) {
    let segs = str.split('/');
    for (let seg of segs) {
        if (seg === '' || seg === '.') {
            return segs.filter(seg => seg && seg !== '.');
        }
    }
    return segs;
}

// Parse a brace expanded pattern into a segment list
// Note: Base is the leading literal segments, or the whole path for a plain path
function parse (str, opts) {
    let abs = str[0] === '/';
    let segs = split(str).map(seg => compile(seg, opts)).filter((seg, i, arr) => {
        return !(seg === GLOBSTAR && arr[i - 1] === GLOBSTAR);
    });
    let n = segs.findIndex(seg => !isString(seg));
    let glob = n > -1;
    let base = (abs ? '/' : '') + (glob ? segs.slice(0, n) : segs).join('/');
    if (opts.nocase) {
        segs = segs.map(seg => {
            return isString(seg) ? new RegExp('^' + escapeRegExp(seg) + '$', 'i') : seg;
        });
    }
    return { pattern: str, abs, base, glob, segs, last: segs.lastIndexOf(GLOBSTAR) };
}

// Return true if any segment from start to end is a dot file
function hidden (segs, start, end) {
    for (let i = start; i < end; i++) {
        if (segs[i][0] === '.') {
            return true;
        }
    }
    return false;
}

// Test path segments against a parsed pattern
// Note: State holds failed globstar positions, to avoid retrying them
function test (pat, segs, pi, si, mode, dot, state) {
    let ps = pat.segs;
    for (; pi < ps.length; pi++, si++) {
        let p = ps[pi];
        if (p === GLOBSTAR) {
            if (pi === ps.length - 1) {
                return dot || !hidden(segs, si, segs.length);
            }
            // Note: After the last globstar the remaining segment count is fixed
            if (pi === pat.last && mode === MODE.EXACT) {
                let k = segs.length - (ps.length - pi - 1);
                if (k < si || (!dot && hidden(segs, si, k))) {
                    return false;
                }
                si = k - 1;
                continue;
            }
            let key = pi * (segs.length + 1) + si;
            if (state.failed?.has(key)) {
                return false;
            }
            for (let k = si; k <= segs.length; k++) {
                if (test(pat, segs, pi + 1, k, mode, dot, state)) {
                    return true;
                }
                if (!dot && k < segs.length && segs[k][0] === '.') {
                    break;
                }
            }
            (state.failed ??= new Set()).add(key);
            return false;
        }
        if (si >= segs.length) {
            return mode === MODE.PARTIAL;
        }
        // Note: Uses typeof here, this runs per segment for every path
        if (typeof p === 'string' ? p !== segs[si] : !p.test(segs[si])) {
            return false;
        }
    }
    return si === segs.length ? mode !== MODE.PARTIAL : mode === MODE.PREFIX;
}

const defs = {
    src: undefined,
    dot: false,
    nocase: false,
    ignore: undefined
};

// Glob matcher for a list of patterns
// Supports: * ** ? [abc] [!abc] {a,b} {1..5} backslash escapes and leading ! negation
// Note: Paths and patterns use forward slashes
// Note: Patterns can also be set with the src option
export class Glob {

    constructor (patterns, opts) {
        if (isObject(patterns)) {
            [patterns, opts] = [opts, patterns];
        }
        this.opts = opts = defaults(opts, defs);
        this.include = [];
        this.exclude = [];
        each(patterns ?? opts.src, str => {
            if (!isString(str)) {
                throw new GlobError('Pattern must be a string');
            }
            if (str[0] === '!') {
                this.add(str.slice(1), true);
            } else {
                this.add(str);
            }
        });
        each(opts.ignore, str => {
            this.add(str, true);
        });
    }

    add (str, exclude) {
        let list = exclude ? this.exclude : this.include;
        each(expandBraces(str), pattern => {
            list.push(parse(pattern, this.opts));
        });
    }

    test (list, path, mode) {
        if (!list.length) {
            return false;
        }
        let segs = split(path);
        let abs = path[0] === '/';
        let { dot } = this.opts;
        for (let pat of list) {
            if ((abs || !pat.abs) && test(pat, segs, 0, 0, mode, dot, {})) {
                return true;
            }
        }
        return false;
    }

    // Return true if path matches an exclude pattern, or is below a match
    ignored (path) {
        return this.test(this.exclude, path, MODE.PREFIX);
    }

    // Return true if path is included and not excluded
    // Note: With no include patterns everything is included
    match (path) {
        if (this.include.length && !this.test(this.include, path, MODE.EXACT)) {
            return false;
        }
        return !this.ignored(path);
    }

    // Return true if a path below dir could match
    partial (dir) {
        if (this.include.length && !this.test(this.include, dir, MODE.PARTIAL)) {
            return false;
        }
        return !this.ignored(dir);
    }

    // Static base paths of the include patterns
    get bases () {
        return toArray(new Set(this.include.map(pat => pat.base)));
    }

    static escape = escapeGlob;

    static get GlobError () {
        return GlobError;
    }

    static get MODE () {
        return MODE;
    }

    static factory () {
        let Fn = this;
        return function factory (...args) {
            return new Fn(...args);
        };
    }

}

// Note: Register type
addType({ n: 'Glob', c: Glob, x: [1, 0, 2, 0] });

export const glob = Glob.factory();
