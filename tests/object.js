import { runInNewContext } from 'node:vm';
import { assign, assignClone, assignDefaults, assignDefaultsClone, assignIn, assignInClone, defaults, merge, mergeClone, mergeDefaults, mergeDefaultsClone, mergeIn, mergeInClone, toShape } from '../lib/util.js';

describe('Object', () => {

    it('toShape', () => {
        expect(toShape({1:2,2:3}, fx.obj1)).to.eql({1:2});
        expect(toShape({1:null,2:{2:3}}, fx.obj2)).to.eql({1:1,2:{2:3}});
        // Nested definitions are copied (not shared with the definition)
        let def = { a: { b: 1 }, list: [1] };
        let res = toShape({}, def);
        expect(res).to.eql(def);
        assert(res.a !== def.a);
        // Plain objects are picked by the shape and missing keys are filled
        expect(toShape({ a: { b: 2, c: 3 } }, def).a).to.eql({ b: 2 });
        expect(toShape({ a: { c: 3 } }, def).a).to.eql({ b: 1 });
        expect(toShape({ a: Object.assign(Object.create(null), { b: 2 }) }, def).a).to.eql({ b: 2 });
        // Primitives, functions, and collections are ignored
        expect(toShape({ a: false }, def).a).to.eql({ b: 1 });
        expect(toShape({ a: fx.fn }, def).a).to.eql({ b: 1 });
        expect(toShape({ a: [2] }, def).a).to.eql({ b: 1 });
        expect(toShape({ a: new Map([['b', 2]]) }, def).a).to.eql({ b: 1 });
        expect(toShape({ a: new Set([2]) }, def).a).to.eql({ b: 1 });
        // Previous name
        expect(defaults).to.equal(toShape);
        // Sources can be any object or iterable with entries
        expect(toShape(new Map([['list', [2]]]), def).list).to.eql([2]);
        expect(toShape(Object.assign(new fx.TestClass(), { list: [3] }), def).list).to.eql([3]);
    });

    it('toShape (leaf values)', () => {
        let obj = new fx.TestClass();
        let url = new URL('http://localhost/');
        // Instances are leaf values, assigned by reference (as a default or a source value)
        expect(toShape({}, { obj }).obj).to.equal(obj);
        expect(toShape({}, { url }).url).to.equal(url);
        expect(toShape({ obj }, { obj: null }).obj).to.equal(obj);
        expect(toShape({ obj }, { obj: new fx.TestClass() }).obj).to.equal(obj);
        expect(toShape({ obj: null }, { obj }).obj).to.equal(obj);
        // Objects with a prototype are leaf values (console, Object.create)
        let log = Object.create({ info: fx.fn });
        let part = { info: fx.fn };
        expect(toShape({}, { log: console }).log).to.equal(console);
        expect(toShape({ log }, { log: console }).log).to.equal(log);
        expect(toShape({ log: obj }, { log: console }).log).to.equal(obj);
        // A leaf is replaced whole (a plain value is not filled from the default)
        expect(toShape({ log: part }, { log: console }).log).to.equal(part);
    });

    it('toShape (instances under a shape)', () => {
        class Logger {
            info () {
                return this;
            }
        }
        let log = new Logger();
        let def = { log: { info: fx.fn, error: fx.fn } };
        // An instance is used whole by reference
        expect(toShape({ log }, def).log).to.equal(log);
        expect(toShape({ log }, def).log.info()).to.equal(log);
        expect(toShape({ log: false }, { log }, def).log).to.equal(log);
        // The first source wins and an instance is never merged into
        expect(toShape({ log }, { log: { error: 1 } }, def).log).to.equal(log);
        expect(toShape({ log: { info: 1 } }, { log }, def).log).to.eql({ info: 1, error: fx.fn });
        expect(Object.keys(log)).to.eql([]);
        // Any object with a prototype is used by reference
        let proto = Object.setPrototypeOf({ constructor: class Pino {}, info: fx.fn }, Logger.prototype);
        let pino = Object.create(proto);
        let inherit = Object.create({ info: fx.fn });
        let url = new URL('http://localhost/');
        expect(toShape({ log: pino }, def).log).to.equal(pino);
        expect(toShape({ log: inherit }, def).log).to.equal(inherit);
        expect(toShape({ log: console }, def).log).to.equal(console);
        expect(toShape({ log: url }, def).log).to.equal(url);
        // Streams
        let io = toShape({ stdout: process.stdout }, { stdout: { write: undefined, colors: false } });
        expect(io.stdout).to.equal(process.stdout);
    });

    it('toShape (definition values are copied)', () => {
        let map = new Map();
        let def = { list: [1, { a: 1 }], a: { tags: ['x'] }, map };
        let one = toShape({}, def);
        let two = toShape({}, def);
        // Arrays taken from the definition are copied for each result
        expect(one).to.eql(def);
        assert(one.list !== def.list && one.list !== two.list);
        assert(one.list[1] !== def.list[1]);
        assert(one.a.tags !== def.a.tags && one.a.tags !== two.a.tags);
        one.list.push(2);
        one.a.tags.push('y');
        expect(def).to.eql({ list: [1, { a: 1 }], a: { tags: ['x'] }, map });
        // Also when a nil source value falls back to the definition
        assert(toShape({ list: null }, def).list !== def.list);
        // Instances in the definition are shared
        assert(one.map === map);
        // Source values are assigned by reference
        let list = [5];
        let tags = [6];
        let res = toShape({ list, a: { tags } }, def);
        assert(res.list === list);
        assert(res.a.tags === tags);
        // Definition can be an iterable with entries
        let arr = [1];
        assert(toShape({}, new Map([['arr', arr]])).arr !== arr);
        expect(toShape({}, new Map([['arr', arr]])).arr).to.eql([1]);
    });

    it('toShape (circular definition)', () => {
        // The result has the same loop as the definition
        let def = { loop: { x: 0 } };
        def.loop.me = def.loop;
        let res = toShape({}, def);
        assert(res.loop !== def.loop);
        assert(res.loop.me === res.loop);
        expect(res.loop.x).to.equal(0);
        // Source values are still picked where the shape loops back
        res = toShape({ loop: { x: 1, me: { me: { x: 5 } } } }, def);
        expect(res.loop.x).to.equal(1);
        expect(res.loop.me.me.x).to.equal(5);
        assert(res.loop.me !== res.loop);
        // A ring in both the source and the definition
        let node = { value: 0 };
        node.next = node;
        let a = { value: 1 };
        let b = { value: 2, next: a };
        a.next = b;
        res = toShape({ list: a }, { list: node });
        expect(res.list.value).to.equal(1);
        expect(res.list.next.value).to.equal(2);
        assert(res.list.next.next === res.list);
        assert(res.list !== a);
        // A definition that refers to itself at the root
        def = { x: 0 };
        def.self = def;
        res = toShape({ x: 1 }, def);
        expect(res.x).to.equal(1);
        expect(res.self.x).to.equal(0);
        assert(res.self.self === res.self);
        // A circular source is bounded by a finite definition
        let src = {};
        src.a = src;
        expect(toShape(src, { a: { a: { x: 0 } } })).to.eql({ a: { a: { x: 0 } } });
        // A shape used under two keys is not circular
        let shape = { x: 0 };
        res = toShape({ a: { x: 1 } }, { a: shape, b: shape });
        expect(res).to.eql({ a: { x: 1 }, b: { x: 0 } });
        assert(res.a !== res.b);
        // Circular leaf arrays in the definition are copied with the same loop
        def = { arr: [] };
        def.arr.push(def.arr);
        res = toShape({}, def);
        assert(res.arr !== def.arr);
        assert(res.arr[0] === res.arr);
    });

    it('toShape (__proto__)', () => {
        let src = JSON.parse('{"__proto__":{"polluted":1}}');
        let res = toShape(src, JSON.parse('{"__proto__":{"polluted":0},"a":1}'));
        expect(res).to.eql({ a: 1 });
        expect(Object.getPrototypeOf(res)).to.equal(Object.prototype);
        expect({}.polluted).to.be.undefined;
    });

    it('assign', () => {
        expect(assign({ 1: 1 }, { 1: 2 })).to.eql({ 1: 2 });
        expect(assign({ 1: 1 }, { 1: null })).to.eql({ 1: 1 });
        expect(assign({ 1: 1 }, { 1: null }, { 1: 3 })).to.eql({ 1: 3 });
        expect(assign({ 1: null }, { 1: undefined })).to.eql({ 1: null });
        let obj = new fx.TestClass();
        let res = assign(obj, { test: 1 });
        assert(res === obj);
        expect(res).to.be.instanceOf(fx.TestClass);
        expect(res.test).to.equal(1);
        // Copies own properties from instances
        expect(assign({}, Object.assign(new fx.TestClass(), { test: 1 }))).to.eql({ test: 1 });
        // Nested values are assigned by reference
        let src = { a: { b: 1 }, obj };
        res = assign({}, src);
        assert(res.a === src.a);
        assert(res.obj === obj);
        // Ignores __proto__
        res = assign({}, JSON.parse('{"__proto__":{"polluted":1},"a":1}'));
        expect(res).to.eql({ a: 1 });
        expect(Object.getPrototypeOf(res)).to.equal(Object.prototype);
        expect(res.polluted).to.be.undefined;
    });

    it('assignClone', () => {
        let obj = { 1: 1, 2: { 3: 3 }, 4: 4 };
        let src = { 1: 2, 2: { 5: 5 }, 4: undefined };
        let res = assignClone(obj, src);
        assert(res !== obj);
        // Last source wins, nil source values are ignored, nested objects are replaced
        expect(res).to.eql({ 1: 2, 2: { 5: 5 }, 4: 4 });
        expect(obj).to.eql({ 1: 1, 2: { 3: 3 }, 4: 4 });
        expect(src).to.eql({ 1: 2, 2: { 5: 5 }, 4: undefined });
        expect(Object.getPrototypeOf(res)).to.equal(Object.prototype);
        // Copies nested plain objects and arrays, not instances
        src = { a: { b: { c: 1 } }, arr: [1, { d: 1 }], obj: new fx.TestClass() };
        res = assignClone(src);
        expect(res).to.eql(src);
        assert(res.a !== src.a);
        assert(res.a.b !== src.a.b);
        assert(res.arr !== src.arr);
        assert(res.arr[1] !== src.arr[1]);
        assert(res.obj === src.obj);
        // An instance as the first argument is not changed
        let inst = new fx.TestClass();
        let keys = Object.keys(inst);
        res = assignClone(inst, { added: 1 });
        assert(res !== inst);
        expect(res.added).to.equal(1);
        expect(Object.keys(inst)).to.eql(keys);
        expect(assignClone()).to.eql({});
    });

    it('assignDefaults', () => {
        expect(assignDefaults({ 1: 1 }, { 1: 2 })).to.eql({ 1: 1 });
        expect(assignDefaults({ 1: 1, 2: null }, { 1: 2, 2: 2 })).to.eql({ 1: 1, 2: 2 });
    });

    it('assignDefaultsClone', () => {
        let obj = { 1: 1, 2: null };
        let res = assignDefaultsClone(obj, { 1: 2, 2: 2 });
        assert(res !== obj);
        expect(res).to.eql({ 1: 1, 2: 2 });
        expect(obj).to.eql({ 1: 1, 2: null });
        expect(Object.getPrototypeOf(res)).to.equal(Object.prototype);
        // Always returns a new object
        let ret = assignDefaultsClone(res, { 3: 3 });
        assert(ret !== res);
        expect(res).to.eql({ 1: 1, 2: 2 });
        // Copies nested plain objects and arrays, not instances
        let src = { a: { b: { c: 1 } }, arr: [1, { d: 1 }], obj: new fx.TestClass() };
        res = assignDefaultsClone(src);
        expect(res).to.eql(src);
        assert(res.a !== src.a);
        assert(res.a.b !== src.a.b);
        assert(res.arr !== src.arr);
        assert(res.arr[1] !== src.arr[1]);
        assert(res.obj === src.obj);
    });

    it('assignIn', () => {
        let obj = Object.create({
            inherit: 1
        });
        expect(assignIn({}, { 1: 1 }, obj)).to.eql({ 1: 1, inherit: 1 });
    });

    it('assignInClone', () => {
        let obj = Object.create({
            inherit: 1
        });
        let res = { 1: 1 };
        let ret = assignInClone(res, obj);
        assert(res !== ret);
        expect(ret).to.eql({ 1: 1, inherit: 1 });
    });

    it('merge', () => {
        expect(merge({ 1: 1 }, { 1: 2 })).to.eql({ 1: 2 });
        expect(merge({ 1: 1 }, { 1: null })).to.eql({ 1: 1 });
        expect(merge({ 1: 1 }, { 1: null }, { 1: 3 })).to.eql({ 1: 3 });
        expect(merge({ 1: null }, { 1: undefined })).to.eql({ 1: null });
        let obj = new fx.TestClass();
        let res = merge(obj, { test: 1 });
        assert(res === obj);
        expect(res).to.be.instanceOf(fx.TestClass);
        expect(res.test).to.equal(1);
        expect(merge({ a: { b: 1, c: { d: 1 } } }, { a: { c: { e: 2 } } })).to.eql({ a: { b: 1, c: { d: 1, e: 2 } } });
        // Arrays are not merged
        expect(merge({ a: [1, 2, 3] }, { a: [4] })).to.eql({ a: [4] });
        // Ignores __proto__
        res = merge({}, JSON.parse('{"__proto__":{"polluted":1},"a":{"__proto__":{"polluted":1}}}'));
        expect(res).to.eql({ a: {} });
        expect(res.polluted).to.be.undefined;
        expect(res.a.polluted).to.be.undefined;
        expect({}.polluted).to.be.undefined;
    });

    it('merge (sources)', () => {
        // Sources are not mutated or shared with the result
        let defs = { a: { b: 1 }, arr: [1] };
        let res = merge({}, defs, { a: { c: 2 } });
        expect(res).to.eql({ a: { b: 1, c: 2 }, arr: [1] });
        expect(defs).to.eql({ a: { b: 1 }, arr: [1] });
        assert(res.a !== defs.a);
        res = mergeDefaults({ a: null }, defs);
        assert(res.a !== defs.a);
        // Nested objects in res are merged in place
        let nested = { b: 1 };
        res = merge({ a: nested }, { a: { c: 2 } });
        assert(res.a === nested);
        expect(nested).to.eql({ b: 1, c: 2 });
        // Circular references in sources are preserved
        let src = { a: { b: 1 } };
        src.a.self = src.a;
        res = merge({}, src);
        assert(res.a !== src.a);
        assert(res.a.self === res.a);
    });

    it('merge (arrays)', () => {
        class List extends Array {}
        let map = new Map();
        let list = new List(1, 2);
        let src = { tags: ['a'], rules: [{ allow: true }, [1, { x: 1 }], map], list };
        // Arrays from sources are copied at any depth
        let res = merge({}, src);
        expect(res).to.eql(src);
        assert(res.tags !== src.tags);
        assert(res.rules !== src.rules);
        assert(res.rules[0] !== src.rules[0]);
        assert(res.rules[1] !== src.rules[1]);
        assert(res.rules[1][1] !== src.rules[1][1]);
        res.tags.push('b');
        res.rules[0].allow = false;
        expect(src.tags).to.eql(['a']);
        expect(src.rules[0]).to.eql({ allow: true });
        // Instances inside arrays and Array subclasses are shared
        assert(res.rules[2] === map);
        assert(res.list === list);
        // Arrays and objects from another realm are copied
        let foreign = runInNewContext('({ arr: [1, { a: 1 }], obj: { b: [2] } })');
        res = merge({}, foreign);
        expect(res.arr.length).to.equal(2);
        assert(Array.isArray(res.arr));
        assert(res.arr !== foreign.arr);
        assert(res.arr[1] !== foreign.arr[1]);
        assert(res.obj !== foreign.obj);
        assert(res.obj.b !== foreign.obj.b);
        // Arrays are replaced whole (never merged)
        expect(merge({ a: [1, 2, 3] }, { a: [9] }).a).to.eql([9]);
        expect(mergeDefaults({ a: [1] }, { a: [9, 8] }).a).to.eql([1]);
        // Sparse arrays keep holes
        // eslint-disable-next-line no-sparse-arrays
        let sparse = merge({}, { a: [1, , 3] }).a;
        expect(sparse.length).to.equal(3);
        assert(!(1 in sparse));
        // Circular references through arrays are preserved
        let cyc = { arr: [] };
        cyc.arr.push(cyc.arr, cyc);
        res = merge({}, { cyc });
        assert(res.cyc !== cyc);
        assert(res.cyc.arr[0] === res.cyc.arr);
        assert(res.cyc.arr[1] === res.cyc);
        // Shared (non-circular) references are copied separately
        let shared = [1];
        res = merge({}, { a: shared, b: shared });
        expect(res).to.eql({ a: [1], b: [1] });
        assert(res.a !== shared && res.b !== shared);
        // The first argument is still mutated in place
        let target = { keep: [1] };
        assert(merge(target, { x: 1 }).keep === target.keep);
        // Clone variants copy arrays from every argument
        assert(mergeDefaultsClone(target).keep !== target.keep);
        // Shallow assign shares arrays
        assert(assign({}, src).tags === src.tags);
    });

    it('merge (instances)', () => {
        let a = Object.assign(new fx.TestClass(), { x: 1 });
        let b = Object.assign(new fx.TestClass(), { y: 2 });
        // Instances are assigned by reference and never merged or mutated
        expect(merge({ obj: a }, { obj: b }).obj).to.equal(b);
        expect(merge({ obj: { z: 1 } }, { obj: a }).obj).to.equal(a);
        expect(merge({ obj: a }, { obj: { z: 1 } }).obj).to.eql({ z: 1 });
        // Objects with a prototype are assigned by reference (console, Object.create)
        let inherit = Object.assign(Object.create({ inherit: 1 }), { own: 1 });
        expect(merge({}, { log: console }).log).to.equal(console);
        expect(merge({}, { obj: inherit }).obj).to.equal(inherit);
        expect(merge({ obj: inherit }, { obj: { z: 1 } }).obj).to.eql({ z: 1 });
        expect(inherit).to.not.have.property('z');
        // Null prototype objects are plain (merged and copied with a null prototype)
        let src = { n: Object.assign(Object.create(null), { x: 1 }) };
        let res = merge({ n: { y: 2 } }, src);
        expect(res.n).to.eql({ x: 1, y: 2 });
        res = merge({}, src);
        assert(res.n !== src.n);
        expect(Object.getPrototypeOf(res.n)).to.equal(null);
        expect(a).to.eql(Object.assign(new fx.TestClass(), { x: 1 }));
        let u1 = new URL('http://a.test/');
        let u2 = new URL('http://b.test/');
        expect(merge({ url: u1 }, { url: u2 }).url).to.equal(u2);
        // Existing instances are kept for defaults
        expect(mergeDefaults({ obj: a }, { obj: { z: 1 } }).obj).to.equal(a);
        expect(mergeDefaults({ obj: a }, { obj: b }).obj).to.equal(a);
        expect(mergeDefaults({ obj: null }, { obj: b }).obj).to.equal(b);
        expect(mergeDefaultsClone({ obj: a }, { obj: { z: 1 } }).obj).to.equal(a);
    });

    it('mergeClone', () => {
        let inst = new fx.TestClass();
        let obj = { 1: 1, 2: { 3: 3, arr: [1, { 4: 4 }] }, inst };
        let src = { 2: { 3: 0, 5: 5 }, 6: [6], 1: undefined };
        let res = mergeClone(obj, src);
        assert(res !== obj);
        // Last source wins, nil source values are ignored, nested objects are merged
        expect(res).to.eql({ 1: 1, 2: { 3: 0, arr: [1, { 4: 4 }], 5: 5 }, inst, 6: [6] });
        expect(obj).to.eql({ 1: 1, 2: { 3: 3, arr: [1, { 4: 4 }] }, inst });
        expect(src).to.eql({ 2: { 3: 0, 5: 5 }, 6: [6], 1: undefined });
        // Copies nested plain objects and arrays from every argument, not instances
        assert(res[2] !== obj[2]);
        assert(res[2] !== src[2]);
        assert(res[2].arr !== obj[2].arr);
        assert(res[2].arr[1] !== obj[2].arr[1]);
        assert(res[6] !== src[6]);
        assert(res.inst === inst);
        // Always returns a new object
        let ret = mergeClone(res);
        assert(ret !== res);
        expect(ret).to.eql(res);
        expect(mergeClone()).to.eql({});
    });

    it('mergeDefaults', () => {
        expect(mergeDefaults({ 1: 1 }, { 1: 2 })).to.eql({ 1: 1 });
        expect(mergeDefaults({ 1: 1, 2: null }, { 1: 2, 2: 2 })).to.eql({ 1: 1, 2: 2 });
    });

    it('mergeDefaultsClone', () => {
        let obj = { 1: 1, 2: { 3: 3 }};
        let res = mergeDefaultsClone(obj, { 2: { 3: 0, 4: 4 }});
        assert(res !== obj);
        assert(res[2] !== obj[2]);
        expect(res).to.eql({ 1: 1, 2: { 3: 3, 4: 4 }});
        expect(obj).to.eql({ 1: 1, 2: { 3: 3 }});
    });

    it('mergeIn', () => {
        let obj = Object.create({
            inherit: 1
        });
        expect(mergeIn({ 2: { 3: 1 }}, { 1: 1, 2: { 3: 3 } }, obj)).to.eql({ 1: 1, 2: { 3: 3 }, inherit: 1 });
    });

    it('mergeInClone', () => {
        let obj = Object.create({
            inherit: 1,
            2: {
                3: 0
            }
        });
        let res = { 1: 1, 2: { 3: 3 } };
        let ret = mergeInClone(res, obj);
        assert(res !== ret);
        assert(res[2] !== ret[2]);
        expect(ret).to.eql({ 1: 1, 2: { 3: 0 }, inherit: 1 });
        expect(res).to.eql({ 1: 1, 2: { 3: 3 } });
    });

    it('freeze', () => {
        let obj = lo.freeze({1:1,2:{2:2}});
        expect(()=>{ obj[2]=2; }).to.throw(TypeError);
        expect(()=>{ obj[2][2]=3; }).to.throw(TypeError);
        // Plain objects and arrays are frozen at any depth
        obj = lo.freeze({ a: { b: [{ c: 1 }] } });
        assert(Object.isFrozen(obj.a) && Object.isFrozen(obj.a.b) && Object.isFrozen(obj.a.b[0]));
        // Nested instances, collections, and Array subclasses are left as is
        class Counter {
            n = 0;
            inc () {
                return ++this.n;
            }
        }
        class List extends Array {}
        let nested = { counter: new Counter(), map: new Map([['k', { a: 1 }]]), date: new Date(0), list: new List(), bytes: new Uint8Array(2), created: Object.create({ a: 1 }) };
        obj = lo.freeze({ ...nested, arr: [nested.counter] });
        for (const val of Object.values(nested)) {
            assert(!Object.isFrozen(val));
        }
        assert(!Object.isFrozen(nested.map.get('k')));
        expect(obj.counter.inc()).to.equal(1);
        assert(Object.isFrozen(obj.arr));
        // The first argument is always frozen
        let counter = lo.freeze(Object.assign(new Counter(), { opts: { a: 1 } }));
        assert(Object.isFrozen(counter) && Object.isFrozen(counter.opts));
        let map = lo.freeze(new Map([['k', { a: 1 }]]));
        assert(Object.isFrozen(map) && Object.isFrozen(map.get('k')));
        // Circular references are ignored
        let cyc = { a: {} };
        cyc.a.up = cyc;
        cyc.self = cyc;
        assert(Object.isFrozen(lo.freeze(cyc)) && Object.isFrozen(cyc.a));
        // Nested values are not frozen if recurse is off
        obj = lo.freeze({ a: {} }, 0);
        assert(Object.isFrozen(obj) && !Object.isFrozen(obj.a));
        expect(lo.freeze(5)).to.equal(5);
        expect(lo.freeze(null)).to.equal(null);
    });

    it('has', () => {
        expect(lo.has(fx.obj1, '1')).to.be.true;
        expect(lo.has(fx.obj2, '2.2')).to.be.true;
        expect(lo.has(fx.obj3, '1')).to.be.false;
    });

    it('hasOwn', () => {
        expect(lo.hasOwn(fx.obj3, '3')).to.be.true;
        expect(lo.hasOwn(fx.obj3, '1')).to.be.false;
    });

    it('get', () => {
        expect(lo.get(fx.obj1, '1')).to.equal(1);
        expect(lo.get(fx.obj2, '2.2')).to.equal(2);
        expect(lo.get(fx.obj3, '1')).to.be.undefined;
    });

    it('getOwn', () => {
        expect(lo.getOwn(fx.obj3, '3')).to.equal(3);
        expect(lo.getOwn(fx.obj3, '1')).to.be.undefined;
    });

    it('set', () => {
        let obj = {1:1};
        lo.set(obj, '2', 2);
        lo.set(obj, '3.0', 1);
        lo.set(obj, '4.test', 1);
        expect(obj[2]).to.equal(2);
        expect(obj[3]).to.be.a('array');
        expect(obj[3][0]).to.equal(1);
        expect(obj[4]).to.be.a('object');
        expect(obj[4].test).to.equal(1);
    });

    it('setOwn', () => {
        let obj = {};
        lo.setOwn(obj, '1', 1);
        lo.setOwn(obj, '2.2', 2);
        expect(obj[1]).to.equal(1);
        expect(obj['2.2']).to.equal(2);
        expect(obj[2]).to.be.undefined;
        // A __proto__ key is an own property (the prototype is not changed)
        expect(lo.setOwn(obj, '__proto__', { x: 1 })).to.eql({ x: 1 });
        expect(Object.getPrototypeOf(obj)).to.equal(Object.prototype);
        assert(Object.hasOwn(obj, '__proto__'));
        expect(obj.x).to.be.undefined;
        expect(Object.keys(obj)).to.include('__proto__');
    });

    it('pick', () => {
        class Foo {
            a = 1;
            get c () {
                return 3;
            }
        }
        let obj = { a: { b: 1, c: 2, d: { e: 5 } }, d: 3, n: null, u: undefined, list: [{ x: 1, y: 2 }, { x: 3 }], 'k.v': 9, foo: new Foo() };
        // Own keys, missing keys are skipped
        expect(lo.pick(obj, ['d', 'n', 'missing'])).to.eql({ d: 3, n: null });
        expect(Object.keys(lo.pick(obj, ['u']))).to.eql(['u']);
        expect(lo.pick(obj, 'd')).to.eql({ d: 3 });
        // Paths create nested objects and arrays
        expect(lo.pick(obj, ['a.b', 'a.d.e'])).to.eql({ a: { b: 1, d: { e: 5 } } });
        expect(lo.pick(obj, ['list.0.y', 'list.1.x'])).to.eql({ list: [{ y: 2 }, { x: 3 }] });
        // Array paths reach keys that contain a dot
        expect(lo.pick(obj, [['a', 'c'], ['k.v']])).to.eql({ a: { c: 2 }, 'k.v': 9 });
        // Picked values are assigned by reference and obj is not changed
        let res = lo.pick(obj, ['a.d']);
        assert(res.a !== obj.a);
        assert(res.a.d === obj.a.d);
        expect(Object.keys(obj.a)).to.eql(['b', 'c', 'd']);
        // A parent and a nested path give the whole parent
        assert(lo.pick(obj, ['a', 'a.b']).a === obj.a);
        assert(lo.pick(obj, ['a.b', 'a']).a === obj.a);
        expect(lo.pick(lo.freeze({ a: { b: 1 } }), ['a', 'a.b'])).to.eql({ a: { b: 1 } });
        // Own keys only (inherited keys are skipped)
        expect(lo.pick(obj, ['foo.a', 'foo.c'])).to.eql({ foo: { a: 1 } });
        expect(lo.pick(new Foo(), ['a', 'c'])).to.eql({ a: 1 });
        // Nil arguments give an empty object
        expect(lo.pick(null, ['a'])).to.eql({});
        expect(lo.pick(obj)).to.eql({});
        expect(lo.pick(obj, [])).to.eql({});
        // Paths with a __proto__ key are skipped
        res = lo.pick(JSON.parse('{"__proto__":{"x":1},"a":{"__proto__":{"y":1}}}'), ['__proto__', '__proto__.x', 'a.__proto__']);
        expect(res).to.eql({});
        expect(Object.getPrototypeOf(res)).to.equal(Object.prototype);
    });

    it('omit', () => {
        class Foo {
            a = 1;
            b = 2;
        }
        // Own keys, missing keys are ignored
        expect(lo.omit({ a: 1, b: 2, c: 3 }, ['a', 'c', 'missing'])).to.eql({ b: 2 });
        expect(lo.omit({ a: 1, b: 2 }, 'a')).to.eql({ b: 2 });
        // Paths copy the plain objects along the path
        let obj = { a: { b: 1, c: { d: 1, e: 2 } }, k: { x: 1 } };
        let res = lo.omit(obj, ['a.b', 'a.c.d']);
        expect(res).to.eql({ a: { c: { e: 2 } }, k: { x: 1 } });
        expect(obj).to.eql({ a: { b: 1, c: { d: 1, e: 2 } }, k: { x: 1 } });
        assert(res.a !== obj.a && res.a.c !== obj.a.c);
        // All other values are assigned by reference
        assert(res.k === obj.k);
        expect(lo.omit({ a: { b: 1, c: 2, d: 3 } }, ['a.b', 'a.c'])).to.eql({ a: { d: 3 } });
        // Array paths reach keys that contain a dot
        expect(lo.omit({ 'k.v': 1, k: { v: 2 } }, [['k.v']])).to.eql({ k: { v: 2 } });
        // A path through an array or an instance is ignored
        let foo = new Foo();
        let list = [{ x: 1, y: 2 }];
        res = lo.omit({ foo, list }, ['foo.a', 'list.0.x']);
        assert(res.foo === foo && res.list === list);
        expect(foo.a).to.equal(1);
        expect(list[0]).to.eql({ x: 1, y: 2 });
        // Own keys of an instance are copied to a plain object
        expect(lo.omit(foo, ['a'])).to.eql({ b: 2 });
        // A frozen source works and the result is not frozen
        res = lo.omit(lo.freeze({ a: { b: 1, c: 2 } }), ['a.b']);
        expect(res).to.eql({ a: { c: 2 } });
        assert(!Object.isFrozen(res) && !Object.isFrozen(res.a));
        // A null prototype is kept along a path
        let bare = Object.assign(Object.create(null), { b: 1, c: 2 });
        res = lo.omit({ bare }, ['bare.b']);
        expect(Object.getPrototypeOf(res.bare)).to.equal(null);
        expect(res.bare.c).to.equal(2);
        assert(!('b' in res.bare));
        // Nil arguments
        expect(lo.omit(null, ['a'])).to.eql({});
        expect(lo.omit({ a: 1 })).to.eql({ a: 1 });
        // A __proto__ key is never copied
        res = lo.omit(JSON.parse('{"__proto__":{"x":1},"a":1}'), ['__proto__.x']);
        expect(res).to.eql({ a: 1 });
        expect(Object.getPrototypeOf(res)).to.equal(Object.prototype);
        assert(!Object.hasOwn(res, '__proto__'));
    });

    it('__proto__ keys (set, fromPairs)', () => {
        // A path with a __proto__ key is ignored
        let obj = {};
        expect(lo.set(obj, '__proto__.x', 1)).to.equal(obj);
        lo.set(obj, 'a.__proto__.x', 1);
        lo.set(obj, ['__proto__'], { x: 1 });
        lo.set(obj, 'b.__proto__', { x: 1 });
        expect(obj).to.eql({});
        expect(Object.getPrototypeOf(obj)).to.equal(Object.prototype);
        expect(({}).x).to.be.undefined;
        // Note: constructor.prototype creates own keys only
        lo.set(obj, 'constructor.prototype.x', 1);
        expect(({}).x).to.be.undefined;
        assert(Object.hasOwn(obj, 'constructor'));
        // Pairs with a __proto__ key are skipped
        let res = lo.fromPairs([['__proto__', { x: 1 }], ['a', 1]]);
        expect(res).to.eql({ a: 1 });
        expect(Object.getPrototypeOf(res)).to.equal(Object.prototype);
        expect(res.x).to.be.undefined;
    });

});
