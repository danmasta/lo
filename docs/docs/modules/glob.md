---
sidebar_position: 1
---
# Glob
Simple glob matcher for paths

#### Features
* Supports `*`, `**`, `?`, character classes, braces, and ranges
* Negation and ignore patterns
* Partial matching for skipping directories during a walk
* Base paths for each pattern
* Options for dot files and case insensitive matching
* Patterns are compiled per path segment, not as one large regex
* Unsupported syntax throws an error, it is never matched as something else
* Works in node, browser, and quickjs

## About
Takes a list of patterns and tests paths against them. It does not read the file system, so it works the same on every runtime and can be used for any path like string, such as file paths, object storage keys, or routes.

## Usage
Create a matcher with the `glob` factory or the `Glob` class
```js
import { glob, Glob } from 'lo';

const g = glob(['src/**/*.js', '!src/vendor'], { dot: true });

g.match('src/lib/util.js'); // true
g.match('src/vendor/a.js'); // false
g.partial('src/lib'); // true
g.ignored('src/vendor/a.js'); // true
g.bases; // ['src']

new Glob('*.md', { nocase: true }).match('README.MD'); // true
```

Signature:
```js
glob(patterns?, opts?);
new Glob(patterns?, opts?);
```
`patterns` can be a `string` or a list of strings. An options object can also be passed as the first argument, with patterns set in `src`

## Options
Name | Type | Description
-----|----- | -----------
`src` | *`string\|string[]`* | Patterns to match. Used when `patterns` is not set. Default is `undefined`
`dot` | *`boolean`* | Whether or not wildcards match dot files. Default is `false`
`nocase` | *`boolean`* | Enable case insensitive matching. Default is `false`
`ignore` | *`string\|string[]`* | Patterns to exclude. Default is `undefined`

## Methods
Name | Description
-----|------------
`match(path)` | Returns `true` if path matches an include pattern and is not excluded. If there are no include patterns everything is included
`partial(dir)` | Returns `true` if a path below `dir` could match. Useful for skipping directories while walking a file tree
`ignored(path)` | Returns `true` if path, or one of its parents, matches an exclude pattern
`add(pattern, exclude?)` | Add a pattern to the include list, or to the exclude list if `exclude` is `true`
`bases` | Base paths of the include patterns, the part before the first wildcard
`Glob.escape(str)` | Escape glob characters in a plain path. Same as [`escapeGlob`](#escaping)

## Patterns
Patterns and paths use forward slashes on all platforms

Pattern | Description
--------|------------
`*` | Match any characters in a single path segment
`**` | Match zero or more path segments
`?` | Match a single character
`[abc]` | Match one character from a set or range, like `[a-z]`
`[!abc]` | Match one character not in a set, `[^abc]` also works
`{a,b}` | Match any of the alternatives, can be nested
`{1..5}` | Match a number or letter range
`\` | Escape the next character
`!pattern` | Exclude matches when used in a list of patterns

Notes:
* A leading `!` only works in a list, like `['src/**', '!src/vendor']`. It works the same as the `ignore` option, and the order of patterns does not matter
* Excluding a directory excludes everything below it
* Wildcards don't match dot files by default, set `dot` to `true` to enable. A pattern segment that starts with a dot, like `.*.js`, always matches them
* Relative patterns match both relative and absolute paths. Absolute patterns only match absolute paths
* Extglobs like `!(a|b)` and posix classes like `[[:alpha:]]` are not supported and will throw a [`GlobError`](#errors)

### Support
Glob syntax varies between tools. This module supports the basic and common tiers, plus brace ranges

Tier | Syntax | Supported | Similar to
-----|--------|-----------|-----------
Basic | `*`, `?`, `[abc]` | Yes | bash defaults, Go `filepath.Match`, Python `fnmatch`
Common | Basic + `**`, `{a,b}` | Yes | bash with `globstar`, Rust `globset`, VS Code
Full | Common + extglobs, posix classes | No | bash with `extglob`, `minimatch`, `picomatch`

## Matching
Each pattern is brace expanded, split on `/`, and compiled one segment at a time. A segment becomes a plain string, a small regex, or a globstar marker. A path is split the same way and its segments are compared in order.

A path is matched when it matches any include pattern and no exclude pattern
```js
const g = glob('**', { ignore: ['**/node_modules', '*.log'] });

g.match('a/b.js'); // true
g.match('a.log'); // false
g.match('a/node_modules/b.js'); // false
```

`partial` is for walking a file tree. It tells you if a directory can contain a match, so you can skip directories without reading them
```js
const g = glob('src/**/*.js');

g.partial('src/lib'); // true
g.partial('docs'); // false
```

`bases` returns the static part of each include pattern, which is where a walk would need to start
```js
glob(['assets/js/**', 'lib/rpc.js', '/usr/{a,b}/*']).bases;
// ['assets/js', 'lib/rpc.js', '/usr/a', '/usr/b']
```

Patterns can be added after creation
```js
const g = glob();

g.add('lib/**');
g.add('lib/tmp', true);

g.match('lib/a.js'); // true
g.match('lib/tmp/a.js'); // false
```

## Escaping
To match a path that has glob characters in its name, escape it first with `escapeGlob`
```js
import { escapeGlob, glob } from 'lo';

escapeGlob('notes+(old)/[1].txt'); // 'notes+\(old)/\[1\].txt'

glob(escapeGlob('notes+(old)/[1].txt')).match('notes+(old)/[1].txt'); // true
```

## Braces
`expandBraces` returns the list of patterns a brace pattern expands to
```js
import { expandBraces } from 'lo';

expandBraces('src/{a,b}/*.{js,ts}');
// ['src/a/*.js', 'src/a/*.ts', 'src/b/*.js', 'src/b/*.ts']

expandBraces('v{1..3}');
// ['v1', 'v2', 'v3']
```
Unbalanced braces and braces with a single item are kept as literal characters

## Errors
Invalid or unsupported patterns throw a `GlobError` when the pattern is added, not when a path is matched
```js
import { glob, GlobError } from 'lo';

try {
    glob('*.!(json)');
} catch (err) {
    err instanceof GlobError; // true
    err.code; // 'ERR_GLOB'
}
```

## Type
`Glob` is registered in the [type](../types.md) registry
```js
import { getType, glob, TYPES } from 'lo';

getType(glob('*.js')) === TYPES.Glob; // true
```
