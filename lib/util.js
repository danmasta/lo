import { REGEX, TYPES, entries, from, hasOwn, is, noop, types } from './constants.js';
import { each, every, forIn, forOwn, map } from './iterate.js';
import { getType, isArray, isCollection, isNil, isNumeric, isObjectLike, isPlainArray, isPlainObject, isRegExp, isString, notNil, of, toArray, toObject, toPath, toString } from './types.js';

// Return a flat array
export function flat (...args) {
    return toArray(...args).flat(Infinity);
}

// Return a compact array (null and undefined removed)
export function compact (...args) {
    return toArray(...args).filter(notNil);
}

// Return a flat and compact array
export function flatCompact (...args) {
    return flat(...args).filter(notNil);
}

export function concat (...args) {
    return Array.prototype.concat.call([], ...args);
}

// Resolve sources against a definition (options, config, etc)
// Uses final argument as the definition (result shape and default values)
// Returns a new object limited to the keys of the definition
// Does not override previously set values (first source wins)
// Sources and definition can be any object or iterable that implements entries
// Note: A plain object in the definition is a nested definition
// A plain source value keeps only the nested definition keys, and missing keys are filled
// An instance is used by reference (never filled)
// Other source values are ignored (primitive, function, collection)
// Note: Any other definition value is a default (first non-nil source value wins)
// Note: Plain objects and arrays from the definition are copied
// Note: A circular definition gives a circular result
export function toShape (...args) {
    args = compact(args);
    let res = {};
    let refs;
    let def = toObject(args.pop());
    args.push(def);
    // Fill acc from val by a nested definition
    // Note: Returns the result in progress if val repeats (circular)
    function resolve (acc, val, shape) {
        let vals = (refs ??= new WeakMap()).get(shape);
        if (!vals) {
            refs.set(shape, vals = new Map());
        }
        let seen = vals.get(val);
        if (seen) {
            return acc ?? seen;
        }
        acc ??= {};
        vals.set(val, acc);
        iterate(acc, val, shape);
        vals.delete(val);
        return acc;
    }
    function iterate (acc, obj, def) {
        forOwn(obj, (val, key) => {
            if (key === '__proto__' || !hasOwn(def, key)) {
                return;
            }
            if (isPlainObject(def[key])) {
                let cur = getOwn(acc, key);
                if (isPlainObject(val)) {
                    // Keep an instance set by an earlier source
                    if (!cur || isPlainObject(cur)) {
                        acc[key] = resolve(cur, val, def[key]);
                    }
                } else if (!cur && isObjectLike(val) && !isCollection(val)) {
                    acc[key] = val;
                }
            } else if (!hasOwn(acc, key) || (isNil(acc[key]) && notNil(val))) {
                acc[key] = obj === def ? copyValue(val) : val;
            }
        });
    }
    each(args, obj => {
        iterate(res, obj, def);
    });
    return res;
}

// Copy plain objects and arrays at any depth
// Note: Other values are returned as is (instances, collections, Array subclasses)
// Note: refs maps each value being copied to the copy (circular references)
function copyValue (val, refs) {
    let t = getType(val);
    if (!t.object) {
        return val;
    }
    let arr = t === TYPES.Array;
    if (!(arr ? isPlainArray(val, t) : isPlainObject(val, t))) {
        return val;
    }
    let res = refs?.get(val);
    if (res) {
        return res;
    }
    let tracked = false;
    if (arr) {
        // Note: Slice keeps holes in sparse arrays
        res = val.slice();
        for (let i = 0; i < res.length; i++) {
            let v = res[i];
            if (isObjectLike(v)) {
                if (!tracked) {
                    (refs ??= new WeakMap()).set(val, res);
                    tracked = true;
                }
                res[i] = copyValue(v, refs);
            }
        }
    } else {
        // Note: Keeps a null prototype
        res = of(val, undefined, t);
        for (const key of Object.keys(val)) {
            let v = val[key];
            if (key === '__proto__') {
                continue;
            }
            if (isObjectLike(v)) {
                if (!tracked) {
                    (refs ??= new WeakMap()).set(val, res);
                    tracked = true;
                }
                v = copyValue(v, refs);
            }
            res[key] = v;
        }
    }
    if (tracked) {
        refs.delete(val);
    }
    return res;
}

// Assign values from src to res
// Note: Merges plain objects up to depth
// Note: Copies plain objects and arrays if copy is true (see copyValue)
function assignFrom (res, src, depth, { defaults, iter, copy }) {
    iter(src, (val, key) => {
        if (key === '__proto__') {
            return;
        }
        let own = hasOwn(res, key);
        let cur = own ? res[key] : undefined;
        if (own && depth && isPlainObject(cur) && isPlainObject(val)) {
            assignFrom(cur, val, depth - 1, { defaults, iter, copy });
        } else if (!own || (notNil(val) && (!defaults || isNil(cur)))) {
            res[key] = copy && isObjectLike(val) ? copyValue(val) : val;
        }
    });
    return res;
}

// Assign values from multiple sources to res with options
// Note: Useful for composing other assign/merge methods
// defaults = Whether or not to overwrite existing values
// recurse = Depth of nested plain objects to merge, -1 or Infinity traverse any depth
// clone = Assign to a new object instead of res
// iter = Function to use for iterating properties
// Note: Plain objects and arrays from sources are copied if recurse or clone is true
// Note: Arrays are replaced, not merged
export function assignWithOpts ({ defaults=0, recurse=0, clone=0, iter=forOwn }={}, res, ...args) {
    res = toObject(res);
    if (clone) {
        args.unshift(res);
        res = {};
    }
    each(args, src => {
        assignFrom(res, src, recurse, { defaults, iter, copy: clone || recurse });
    });
    return res;
}

// Assign values from multiple sources to res
// Source properties that resolve to nil are ignored if res value already exists
// Note: If res is not an object it is converted to one if possible
export function assign (...args) {
    return assignWithOpts(undefined, ...args);
}

// Same as assign, returns a new object (res is not changed)
export function assignClone (...args) {
    return assignWithOpts({ clone: 1 }, ...args);
}

export function assignDefaults (...args) {
    return assignWithOpts({ defaults: 1 }, ...args);
}

export function assignDefaultsClone (...args) {
    return assignWithOpts({ defaults: 1, clone: 1 }, ...args);
}

export function assignIn (...args) {
    return assignWithOpts({ iter: forIn }, ...args);
}

export function assignInClone (...args) {
    return assignWithOpts({ iter: forIn, clone: 1 }, ...args);
}

// Recursively assign values from multiple sources to res
// Source properties that resolve to nil are ignored if res value already exists
// Note: If res is not an object it is converted to one if possible
// Note: Only plain objects are merged (not arrays, class instances, or Object.create(proto))
// Note: Plain objects and arrays from sources are copied, all other values are shared
export function merge (...args) {
    return assignWithOpts({ recurse: -1 }, ...args);
}

// Same as merge, returns a new object (res is not changed)
export function mergeClone (...args) {
    return assignWithOpts({ recurse: -1, clone: 1 }, ...args);
}

export function mergeDefaults (...args) {
    return assignWithOpts({ defaults: 1, recurse: -1 }, ...args);
}

export function mergeDefaultsClone (...args) {
    return assignWithOpts({ defaults: 1, recurse: -1, clone: 1 }, ...args);
}

export function mergeIn (...args) {
    return assignWithOpts({ recurse: -1, iter: forIn }, ...args);
}

export function mergeInClone (...args) {
    return assignWithOpts({ recurse: -1, iter: forIn, clone: 1 }, ...args);
}

// Recursively freeze an object to become immutable
// Note: obj is always frozen
// Note: Only nested plain objects and arrays are frozen
// Other nested values are left as is (instances, collections, Array subclasses)
// Note: Circular references are ignored
export function freeze (obj, recurse=1, refs) {
    if (recurse) {
        refs ??= new WeakSet();
        forOwn(obj, val => {
            let t = getType(val);
            if ((isPlainObject(val, t) || isPlainArray(val, t)) && !refs.has(val)) {
                refs.add(val);
                freeze(val, recurse, refs);
            }
        });
    }
    return Object.freeze(obj);
}

export function getOwn (obj, key) {
    if (notNil(obj) && hasOwn(obj, key)) {
        return obj[key];
    }
}

// Note: A __proto__ key is defined as an own property (the prototype is not changed)
export function setOwn (obj, key, val) {
    if (notNil(obj)) {
        if (key === '__proto__') {
            Object.defineProperty(obj, key, { value: val, writable: true, enumerable: true, configurable: true });
            return val;
        }
        return obj[key] = val;
    }
}

export function has (obj, path) {
    if (notNil(obj)) {
        return every(toPath(path), key => {
            if (hasOwn(obj, key)) {
                obj = obj[key];
            } else {
                return false;
            }
        }, { notNil: true });
    }
    return false;
}

export function get (obj, path, def) {
    if (notNil(obj)) {
        let found = every(toPath(path), key => {
            if (!hasOwn(obj, key)) {
                return false;
            } else {
                obj = obj[key];
            }
        }, { notNil: true });
        if (!found || isNil(obj)) {
            return def;
        }
        return obj;
    }
}

// Note: A path with a __proto__ key is ignored
export function set (obj, path, val) {
    let cur = obj;
    path = toPath(path);
    if (isObjectLike(obj) && !path.includes('__proto__')) {
        each(path, (key, index, arr) => {
            if (index === arr.length - 1) {
                cur[key] = val;
            } else {
                if (hasOwn(cur, key)) {
                    if (isObjectLike(cur[key]) && !isArray(cur[key])) {
                        cur = cur[key];
                    } else {
                        if (isNumeric(arr[index + 1])) {
                            cur = cur[key] = isArray(cur[key]) ? cur[key] : [];
                        } else {
                            cur = cur[key] = {};
                        }
                    }
                } else {
                    cur = cur[key] = isNumeric(arr[index + 1]) ? [] : {};
                }
            }
        });
    }
    return obj;
}

// Pick own properties from obj into a new object
// paths: List of keys or paths (a.b or ['a', 'b'])
// Note: Missing paths are skipped
// Note: Nested objects and arrays along a path are created new
// Picked values are assigned by reference
export function pick (obj, paths) {
    let res = {};
    each(paths, path => {
        let keys = toPath(path);
        if (keys.includes('__proto__') || !has(obj, keys)) {
            return;
        }
        let src = obj;
        let dst = res;
        every(keys, (key, index) => {
            let val = src[key];
            if (index === keys.length - 1) {
                dst[key] = val;
            } else if (hasOwn(dst, key)) {
                // Note: A parent picked earlier already holds the nested value
                if (dst[key] === val) {
                    return false;
                }
                dst = dst[key];
            } else {
                dst = dst[key] = isArray(val) ? [] : {};
            }
            src = val;
        }, { notNil: true });
    });
    return res;
}

// Copy own properties from obj into a new object without the given paths
// paths: List of keys or paths (a.b or ['a', 'b'])
// Note: Plain objects along a path are copied (obj is not mutated)
// A path through any other value is ignored (array, instance)
// All other values are assigned by reference
export function omit (obj, paths) {
    let res = assign({}, obj);
    let copied;
    each(paths, path => {
        let keys = toPath(path);
        let dst = res;
        every(keys, (key, index) => {
            if (index === keys.length - 1) {
                delete dst[key];
                return;
            }
            let val = getOwn(dst, key);
            if (!isPlainObject(val)) {
                return false;
            }
            if (!copied?.has(val)) {
                val = dst[key] = assign(of(val), val);
                (copied ??= new WeakSet()).add(val);
            }
            dst = val;
        }, { notNil: true });
    });
    return res;
}

export function keys (obj) {
    if (notNil(obj)) {
        return Object.keys(obj);
    }
    return [];
}

export function join (obj, sep=',') {
    if (notNil(obj)) {
        return Array.prototype.join.call(obj, toString(sep));
    }
    return '';
}

// Split string on char
// Note: Supports regex, adds global flag if it doesn't exist
// Note: Quote handling only works for RegExps
// If you enable quotes and pass a String for char it will be converted to RegExp
// limit: Number matches to split on
// trim: Trim whitespace from result strings
// quotes: Ignore match if quoted
// quote: Character to match as quote (", ', or auto detect)
// extract: Remove quotes from result strings
// compact: Remove empty strings from result
export function split (str, char, { limit=Infinity, trim, inclusive=0, quotes=0, quote, extract, compact=1 }={}) {
    str = toString(str);
    let index = 0;
    let m;
    let match;
    let sub = '';
    let res = [];
    let quoted = 0;
    let empty = !char || !!char.test?.('');
    let push = () => {
        if (trim) {
            sub = sub.trim();
        }
        if (extract && quote) {
            if (sub.at(0) === quote && sub.at(-1) === quote) {
                sub = sub.slice(1, -1);
            }
        }
        if (sub || !compact) {
            res.push(sub);
        }
    };
    if (quotes && isString(char)) {
        char = new RegExp(char);
    }
    if (isRegExp(char)) {
        let { source, flags } = char;
        if (quotes) {
            source = `["']|` + source;
        }
        if (!flags.includes('g')) {
            flags += 'g';
        }
        char = new RegExp(source, flags);
        while ((match = char.exec(str)) !== null && ([m] = match)) {
            if (quotes && m === '"' || m === "'") {
                if (!quote) {
                    quote = m;
                }
                if (m !== quote) {
                    continue;
                }
                quoted = !quoted;
                // Always need to continue from quotes
                continue;
            }
            if (quotes && quoted) {
                // Zero length
                if (!m) {
                    char.lastIndex++;
                }
                continue;
            }
            if (!limit) {
                break;
            }
            // Regular
            if (m) {
                sub = str.slice(index, match.index);
                push();
                index = char.lastIndex;
            // Zero length
            } else {
                if (empty) {
                    match.index++;
                }
                if (index !== match.index) {
                    sub = str.slice(index, match.index);
                    push();
                    index = match.index;
                }
                // If match is zero length, lastIndex wont't increment normally
                char.lastIndex++;
            }
            limit--;
        }
    } else {
        while ((match = str.indexOf(char, index)) > -1) {
            if (!limit) {
                break;
            }
            if (empty) {
                if (match >= str.length) {
                    break;
                };
                match++;
            }
            sub = str.slice(index, match);
            push();
            index = match + char.length;
            limit--;
        }
    }
    if (index < str.length) {
        sub = str.slice(index);
        push();
    }
    return res;
}

export function toPairs (obj) {
    return map(obj, (val, key) => {
        return [key, val];
    }, 0);
}

// Note: A __proto__ key is skipped
export function fromPairs (arr) {
    let res = {};
    each(arr, pair => {
        if (pair[0] !== '__proto__') {
            res[pair[0]] = pair[1];
        }
    });
    return res;
}

// Uppercase
export function toUpper (str) {
    return toString(str).toUpperCase();
}

// Lowercase
export function toLower (str) {
    return toString(str).toLowerCase();
}

function toCase (str, head=str=>str, tail=str=>str) {
    str = toString(str);
    let char = str.codePointAt(0) ?? -1;
    if (char === -1) {
        return str;
    }
    let i = char > 0xFFFF ? 2 : 1;
    return head(String.fromCodePoint(char)) + tail(str.slice(i));
}

export function capitalize (str) {
    return toCase(str, toUpper, toLower);
}

export function toUpperFirst (str) {
    return toCase(str, toUpper);
}

export function toLowerFirst (str) {
    return toCase(str, toLower);
}

// https://tc39.es/ecma262/multipage/text-processing.html#table-binary-unicode-properties
export function deburr (str) {
    return toString(str).normalize('NFD').replace(REGEX.diacritics, '');
}

// https://unicode.org/reports/tr44/#GC_Values_Table
export function words (str) {
    return split(str, REGEX.words);
}

function compound (str, fn=val=>val, sep='') {
    return join(map(words(str), fn), sep);
}

// Uppercase, space separated
export function toUpperCase (str) {
    return compound(str, toUpper, ' ');
}

// Lowercase, space separated
export function toLowerCase (str) {
    return compound(str, toLower, ' ');
}

export function toCamelCase (str) {
    return compound(str, (val, i) => {
        return i ? capitalize(val) : toLower(val);
    });
}

export function toKebabCase (str) {
    return compound(str, toLower, '-');
}

export function toSnakeCase (str) {
    return compound(str, toLower, '_');
}

export function toPascalCase (str) {
    return compound(str, capitalize);
}

export function toStartCase (str) {
    return compound(str, capitalize, ' ');
}

export function replace (str, ptn, rpl) {
    str = toString(str);
    if (ptn) {
        return str.replace(ptn, rpl ?? '$&');
    }
    return str;
}

const htmlEscapes = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
    'amp': '&',
    'lt': '<',
    'gt': '>',
    'quot': '"',
    '#39': "'"
};

export function escapeHTML (str) {
    return replace(str, REGEX.html, (match, char) => {
        return htmlEscapes[char];
    });
}

export function unescapeHTML (str) {
    return replace(str, REGEX.htmlEscaped, (match, char) => {
        return htmlEscapes[char];
    });
}

// Escape a string for use in a regex
// Note: Dash is hex escaped, a backslash dash is invalid with the u and v flags
export function escapeRegExp (str) {
    return replace(str, REGEX.regexp, char => {
        return char === '-' ? '\\x2d' : '\\' + char;
    });
}

// Escape glob characters in a plain path
// Note: Parens are escaped so a plain path can't read as an extglob
// Note: The set needs to cover all syntax the Glob class supports
export function escapeGlob (str) {
    return replace(str, REGEX.glob, '\\$&');
}

export function pad (str, len=0, char) {
    str = toString(str);
    if (len <= str.length) {
        return str;
    }
    let dif = len - str.length;
    return str.padStart(str.length + Math.floor(dif / 2), char).padEnd(len, char);
}

export function padLeft (str, len=0, char) {
    return toString(str).padStart(len, char);
}

export function padRight (str, len=0, char) {
    return toString(str).padEnd(len, char);
}

export function trim (str) {
    return toString(str).trim();
}

export function trimLeft (str) {
    return toString(str).trimStart();
}

export function trimRight (str) {
    return toString(str).trimEnd();
}

// Run an iterator fn for each line in str
export function eachLine (str, fn=noop, inclusive=0) {
    str = toString(str);
    let match;
    let regex = new RegExp(REGEX.eol.source, 'g');
    let i = 0;
    let n = 0;
    while ((match = regex.exec(str)) !== null) {
        fn(str.slice(i, inclusive ? regex.lastIndex : match.index), n, match[0]);
        n++;
        i = regex.lastIndex;
    }
    // Handle remaining string from last match
    fn(str.slice(i), n, '');
}

// Run an iterator fn for each line in str
// Return an array of return values
export function mapLine (str, fn=noop, inclusive=0) {
    let res = [];
    eachLine(str, (line, num, eol) => {
        res.push(fn(line, num, eol));
    }, inclusive);
    return res;
}

// Because line lengths are variable, len param acts like an offset
// count of chars to add per line, instead of an absolute length
function padLineFn (fn) {
    return function padLine (str, len=0, { char, head=0, inclusive=0 }={}) {
        return join(mapLine(str, (line, num, eol) => {
            return (num || head ? fn(line, line.length + len, char) : line) + (inclusive ? '' : eol);
        }, inclusive), null);
    };
}

export const padLine = padLineFn(pad);
export const padLineLeft = padLineFn(padLeft);
export const padLineRight = padLineFn(padRight);

// Note: Replaces circular references with '[Circular]'
// Note: parents holds the objects that contain val (this is the direct parent)
// A value used more than once is not circular
function JSONReplacer () {
    let parents = [];
    return function (key, val) {
        if (isObjectLike(val)) {
            while (parents.length && parents.at(-1) !== this) {
                parents.pop();
            }
            if (parents.includes(val)) {
                return '[Circular]';
            }
            parents.push(val);
        }
        return val;
    };
}

// Return negative zero as a string
// Note: String conversion drops the sign of negative zero
function negZero (val) {
    return is(val, -0) ? '-0' : val;
}

// Render single value (collapse containers to [Type] tag)
function member (val) {
    let type = getType(val);
    if (type === TYPES.Object || type === TYPES.Instance || type.collection) {
        return `[${type.name}]`;
    }
    return toString(negZero(val));
}

// Render a type block with prefix and entries (Object, Set, Map)
function wrap (pre, entries) {
    return entries.length ? `${pre}{ ${entries.join(', ')} }` : `${pre}{}`;
}

// Lightweight inspect for format/fmt
// Single-level output for containers and functions (leaf types use toString)
// Note: Swappable with full inspect
export function inspectLite (obj, opts) {
    let type = getType(obj);
    switch (type) {
        case TYPES.Object:
        case TYPES.Instance:
            return wrap('', entries(obj).map(([k, v]) => k + ': ' + member(v)));
        case TYPES.Set:
            return wrap(`Set(${obj.size}) `, from(obj, member));
        case TYPES.Map:
            return wrap(`Map(${obj.size}) `, from(obj, ([k, v]) => member(k) + ' => ' + member(v)));
    }
    if (type.type === types[6]) {
        return obj.name ? `[${type.name}: ${obj.name}]` : `[${type.name} (anonymous)]`;
    }
    return toString(negZero(obj));
}

// Format string with optional inspect options
export function formatWithOpts ({ inspectArgs=false, inspect=inspectLite, ...opts }={}, str, ...args) {
    // Note: First arg not a fmt string (inspect and join)
    if (inspectArgs && !isString(str) && (notNil(str) || args.length)) {
        return join(map([str, ...args], val => inspect(val, opts)), ' ');
    }
    let res = replace(str, REGEX.fmt, (match, char) => {
        // Handle escape
        if (char === '%') {
            return char;
        }
        // If no corresponding argument don't replace
        if (!args.length) {
            return match;
        }
        let val = args.shift();
        let type = getType(val);
        switch (char) {
            case 's':
                return inspect(val, { ...opts, depth: 0 });
            // Note: Bigint is returned as digits with no n suffix
            // Note: Negative zero keeps its sign
            case 'd':
                if (type === TYPES.BigInt) {
                    return toString(val);
                }
                return type === TYPES.Symbol ? NaN : negZero(Number(val));
            case 'i':
                if (type === TYPES.BigInt) {
                    return toString(val);
                }
                // Note: No radix (for hex string support)
                return type === TYPES.Symbol ? NaN : negZero(parseInt(val));
            case 'f':
                return type === TYPES.Symbol ? NaN : negZero(parseFloat(val));
            case 'j':
                return JSON.stringify(val, JSONReplacer(), 0);
            // Note: Full object including non-enumerable properties and proxies
            case 'o':
                return inspect(val, { ...opts, showHidden: true, showProxy: true, depth: 4 });
            // Note: Full object excluding non-enumerable properties and proxies
            case 'O':
                return inspect(val, { ...opts, showHidden: false });
            // Note: Ignored
            case 'c':
                return '';
            default:
                return match;
        }
    });
    if (args.length && inspectArgs) {
        return join([res, ...map(args, val => inspect(val, opts))], ' ');
    }
    return res;
}

// Return a format fn with pre-defined inspect options
export function formatter (defs) {
    return function format (...args) {
        return formatWithOpts(defs, ...args);
    };
}

export const format = formatter();

export function isAbsolutePath (str) {
    return REGEX.absolute.test(str);
}

export { hasOwn } from './constants.js';
// Aliases
// Note: defaults is the previous name for toShape
export {
    format as fmt,
    toShape as defaults
};
