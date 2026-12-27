---
sidebar_position: 2
---
# LRU
Simple LRU cache with space and time expiry

#### Features
* Evicts the least recently used record when full
* Absolute (`ttl`) and sliding (`idle`) time expiry, can be combined
* Passive expiry on read, or active expiry on a timer
* Stale reads while a record is being refreshed
* Refresh callback with backoff on failure
* Dispose and error hooks
* Iterates like a `Map`
* Works in node, browser, and quickjs

## About
Stores records in a `Map` and uses its insertion order to track recency. A read moves the record to the end, and a write evicts from the front when the cache is over `max`.

Time expiry is optional. Records can expire a fixed time after they are set, a fixed time after they were last read, or both.

## Usage
Create a cache with the `lru` factory or the `LRU` class
```js
import { lru, LRU } from 'lo';

const cache = lru({ max: 2 });

cache.set('a', 1).set('b', 2);
cache.get('a'); // 1
cache.set('c', 3);

cache.has('b'); // false (least recently used)
cache.has('a'); // true
cache.size; // 2

new LRU({ max: 100, ttl: 60000 });
```

#### Signature
```js
lru(opts?);
```

## Options
Name | Type | Description
-----|----- | -----------
`max` | *`number`* | Maximum records to hold. `0` stores nothing, `Infinity` is unbounded. Default is `1024`
`ttl` | *`number`* | Time to live in ms, measured from when the record was set. Default is `undefined`
`idle` | *`number`* | Time to live in ms, measured from the last read. Default is `undefined`
`stale` | *`boolean`* | Whether or not to serve expired records. Default is `true`
`refresh` | *`function`* | Called when a record expires, a returned value is used as replacement. Default is `undefined`
`onDispose` | *`function`* | Called when a record is evicted for space. Default is `undefined`
`onError` | *`function`* | Called when `refresh` or `onDispose` throws. Default is `undefined`
`active` | *`boolean\|number`* | Expire unread records on a timer. A number sets the minimum time between sweeps in ms. Default is `false`

Options are read once when the cache is created

## Methods
Name | Description
-----|------------
`get(key)` | Returns the value for `key` and marks it as most recently used. Returns `undefined` if not found
`set(key, val)` | Add or replace a record. Returns the cache
`has(key)` | Returns `true` if `get` would return a value for `key`
`peek(key)` | Returns the value for `key` without updating recency or triggering expiry
`delete(key)` | Remove a record. Returns `true` if it existed
`clear()` | Remove all records and stop the timer
`expires(key)` | Time left in ms before `key` expires. Returns `Infinity` if no expiry is set, `undefined` if not found
`isExpired(key)` | Returns `true` if `key` exists and its time has run out
`isFull()` | Returns `true` if the cache holds `max` records
`size` | Count of records held
`entries()`, `keys()`, `values()` | Iterators in order from least to most recently used
`LRU.factory(defaults?)` | Returns a factory function with default options

## Expiry
Records are evicted for space when the cache holds more than `max`. The least recently used record goes first. Only `get` counts as a use: `peek` and `has` do not change the order.

Time expiry uses two options:
* `ttl` is absolute. The record expires a fixed time after it was set, no matter how often it is read
* `idle` is sliding. Each `get` resets it

When both are set, the earlier deadline wins
```js
// Expire after 30 minutes without a read, or 24 hours in total
const sessions = lru({ idle: 30 * 60000, ttl: 24 * 3600000 });

sessions.set('id', { user: 1 });
sessions.expires('id'); // 1800000
```
Setting a key again replaces the record and restarts both timers

### Passive and active
By default expiry is passive. An expired record is only removed when it is read, so unread records stay in memory until they are evicted for space.

Set `active` to remove them on a timer instead
```js
const cache = lru({ ttl: 5000, active: true });
```
##### Notes
* One timer serves the whole cache, and it does not keep the process alive
* Expiries close together are handled in one sweep, so a record can be removed up to 128ms late with `active: true`
* The time between sweeps grows with the size of the cache, to keep the cost low for large caches
* `active: 50` sets the minimum time between sweeps to 50ms
* Reads still check expiry exactly in both modes

## Stale
The `stale` option sets what a read returns for an expired record. It applies to `get`, `has`, `peek`, and iteration, so they always agree.

When `stale` is `true` (default), an expired record is still returned. Without a `refresh` function it is returned one last time and then removed
```js
const cache = lru({ ttl: 1000 });

cache.set('a', 1);
// After 1 second
cache.isExpired('a'); // true
cache.get('a'); // 1
cache.get('a'); // undefined
```

When `stale` is `false`, an expired record is never returned
```js
const cache = lru({ ttl: 1000, stale: false });

cache.set('a', 1);
// After 1 second
cache.has('a'); // false
cache.get('a'); // undefined
```
Use `isExpired` or `expires` to check if a record is still fresh

## Refresh
`refresh` is called when a record expires because of time. It gets the key, the old value, and the cache. The value it returns is stored as a new record
```js
const cache = lru({
    ttl: 60000,
    refresh: async key => {
        return await db.load(key);
    }
});
```
##### Notes
* The refresh function can be sync or async, and always completes after the read that triggered it
* While it runs, reads return the old value if `stale` is `true`, or `undefined` if not
* Reads during a refresh don't start another one
* If the key is set, deleted, or cleared while it runs, the result is discarded
* It is not called on a miss, or when a record is evicted for space

Return `BREAK` to remove the record instead of replacing it
```js
import { BREAK, lru } from 'lo';

const cache = lru({
    ttl: 60000,
    refresh: async key => {
        const val = await db.load(key);
        return val ?? BREAK;
    }
});
```

### Failures
If `refresh` throws, the error is passed to `onError`. What happens to the record depends on `stale`:
* `true`: the record is kept and still returned. The next refresh is tried after one more `ttl` (or `idle`) interval
* `false`: the record is removed

## Hooks
`onDispose` is called after a record is evicted for space. It is not called for `delete`, `clear`, or time expiry
```js
const cache = lru({
    max: 100,
    onDispose: (key, val, cache) => {
        val.close();
    }
});
```

`onError` is called when `refresh` or `onDispose` throws or rejects. Errors are never thrown from `get` or `set`
```js
import { lru, SYMBOLS } from 'lo';

const cache = lru({
    ttl: 60000,
    refresh: key => db.load(key),
    onError: (err, key, event, cache) => {
        event === SYMBOLS.expired; // true for refresh
        event === SYMBOLS.evicted; // true for onDispose
    }
});
```

## Iteration
A cache iterates as `[key, value]` pairs, from least to most recently used. Iterating does not change the order or trigger expiry
```js
const cache = lru();

cache.set('a', 1).set('b', 2);

[...cache]; // [['a', 1], ['b', 2]]
[...cache.keys()]; // ['a', 'b']
```

It also works with the iteration methods
```js
import { each, map } from 'lo';

each(cache, (val, key) => {});
map(cache, val => val * 2); // [2, 4]
```
Expired records are skipped when `stale` is `false`. They still count towards `size` until they are removed

## Factory
`LRU.factory` returns a function that creates caches with a set of default options
```js
const cache = LRU.factory({ ttl: 60000, active: true });

const users = cache({ max: 500 });
const pages = cache({ max: 50 });
```

## Benchmarks
Quick benchmark, each test ran 2 million operations on a cache with `max: 1024`, best of 5 runs (`i7`, `wsl2`, node `v24`)

Test | Description | `LRU` | Plain `Map`
-----|-------------|-------|------------
Write | Every `set` evicts a record | 3.9M ops/s | 4.4M ops/s
Read | Every `get` is a hit | 16.0M ops/s | 41.5M ops/s
Mixed | 75% reads, 25% writes | 8.5M ops/s | 12.0M ops/s

##### Notes
* Plain `Map` is a minimal LRU with no features, using the same delete and set approach. It shows the upper bound for this storage choice
* Setting `ttl` made no measurable difference (3.8M writes, 15.5M reads)
* An active sweep costs about 1ms per 100,000 records. The time between sweeps scales with size to keep that near 1% of one core

These are micro benchmarks, so treat the numbers as a rough guide. For most application caches the work being cached costs far more than the cache itself.

### Design
The LRU cache is built on top of a single `Map` to stay small, self contained, and portable across runtimes.

Faster designs exist, such as storing records in fixed size arrays with index links. That was considered and not used:
* It needs a fixed capacity, which doesn't fit `max: Infinity`
* Most of the gain comes from JIT optimization, so runtimes without a JIT like quickjs benefit the least
* It adds a lot of code for link management compared to a `Map` that already keeps order

## Type
`LRU` is registered in the [type](../types.md) registry
```js
import { getType, lru, TYPES } from 'lo';

getType(lru()) === TYPES.LRU; // true
```
