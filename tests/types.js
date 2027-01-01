import { EventEmitter } from 'node:events';
import { createReadStream } from 'node:fs';
import { env } from 'node:process';
import { Duplex, PassThrough, Readable, Stream, Transform, Writable } from 'node:stream';
import { StringDecoder } from 'node:string_decoder';
import { runInNewContext } from 'node:vm';
import { settings, TYPES } from '../lib/constants.js';
import {
    getCtorType,
    getType,
    hasForEach,
    isCollection,
    isError,
    of,
    toArray,
    toString,
    toType
} from '../lib/types.js';

describe('Types', () => {

    it('get type by instance', async () => {
        // Instances should be type of the constructor
        expect(getType({})).to.equal(TYPES.Object);
        expect(getType([])).to.equal(TYPES.Array);
        expect(getType(Object.create(Number.prototype))).to.equal(TYPES.Number);
        expect(getType(Object.create(null))).to.equal(TYPES.Object);
        expect(getType(Object.create({}))).to.equal(TYPES.Object);
        expect(getType(123)).to.equal(TYPES.Number);
        expect(getType(new Number(123))).to.equal(TYPES.Number);
        expect(getType(true)).to.equal(TYPES.Boolean);
        expect(getType(new Date)).to.equal(TYPES.Date);
        expect(getType(NaN)).to.equal(TYPES.NaN);
        expect(getType(null)).to.equal(TYPES.Null);
        expect(getType(undefined)).to.equal(TYPES.Undefined);
        expect(getType(fx.arrow)).to.equal(TYPES.Function);
        expect(getType(fx.fn)).to.equal(TYPES.Function);
        expect(getType(fx.promise)).to.equal(TYPES.Promise);
        expect(getType(new fx.TestArray)).to.equal(TYPES.Array);
        expect(getType(fx.readable)).to.equal(TYPES.Readable);
        expect(getType(fx.buff)).to.equal(TYPES.Buffer);
        expect(getType(new EventEmitter)).to.equal(TYPES.EventEmitter);
        expect(getType(new StringDecoder)).to.equal(TYPES.StringDecoder);
        expect(getType(await import('../lib/types.js'))).to.equal(TYPES.Module);
        expect(lo.isPlainObject(await import('../lib/types.js'))).to.be.false;
        expect(getType(env)).to.equal(TYPES.Env);
        // Constructor functions should be type of Function
        expect(getType(Promise)).to.equal(TYPES.Function);
        expect(getType(Boolean)).to.equal(TYPES.Function);
        expect(getType(fx.TestClass)).to.equal(TYPES.Function);
        expect(getType(fx.TestError)).to.equal(TYPES.Function);
        expect(getType(fx.TestArray)).to.equal(TYPES.Function);
        // Type defs are plain objects, not their own type
        expect(getType(TYPES.Array)).to.equal(TYPES.Object);
        expect(getType(TYPES.Set)).to.equal(TYPES.Object);
    });

    it('get type for plain objects and instances', () => {
        class A extends fx.TestSubClass {}
        class B extends A {}
        class C extends B {}
        // Objects with the Object constructor (or none) are Object
        expect(getType({ constructor: fx.TestClass })).to.equal(TYPES.Object);
        expect(getType({ [Symbol.toStringTag]: 'Map' })).to.equal(TYPES.Object);
        expect(getType(Object.create(Object.create(null)))).to.equal(TYPES.Object);
        expect(getType(runInNewContext('({ a: 1 })'))).to.equal(TYPES.Object);
        expect(getType(Math)).to.equal(TYPES.Object);
        expect(getType(Object.create({ a: 1 }))).to.equal(TYPES.Object);
        expect(getType(Object.create(Object.create(Object.create(Object.create({})))))).to.equal(TYPES.Object);
        expect(getType(console)).to.equal(TYPES.Object);
        expect(getType(runInNewContext('Object.create({ a: 1 })'))).to.equal(TYPES.Object);
        // Instances of an unregistered constructor are Instance
        expect(getType(new fx.TestClass)).to.equal(TYPES.Instance);
        expect(getType(new fx.TestSubClass)).to.equal(TYPES.Instance);
        expect(getType(new C)).to.equal(TYPES.Instance);
        expect(getType(Object.create(fx.TestClass.prototype))).to.equal(TYPES.Instance);
        expect(getType(Object.create({ constructor: fx.TestClass }))).to.equal(TYPES.Instance);
        expect(getType(runInNewContext('new (class Foo {})'))).to.equal(TYPES.Instance);
        // Subclasses of registered types resolve to the parent
        expect(getType(new (class extends Map {}))).to.equal(TYPES.Map);
        expect(getType(new fx.TestError)).to.equal(TYPES.Error);
        expect(TYPES.Instance.object).to.be.true;
        expect(lo.isObject({})).to.be.true;
        expect(lo.isObject(Object.create(null))).to.be.true;
        expect(lo.isObject(Object.create({}))).to.be.true;
        expect(lo.isObject(new fx.TestClass)).to.be.false;
        expect(lo.isObject([])).to.be.false;
        expect(lo.isObject(null)).to.be.false;
        // Plain is structural (prototype is Object.prototype or null)
        expect(lo.isPlainObject({})).to.be.true;
        expect(lo.isPlainObject({ constructor: fx.TestClass })).to.be.true;
        expect(lo.isPlainObject(Object.create(null))).to.be.true;
        // A null prototype object used as a parent is not a root prototype
        expect(lo.isPlainObject(Object.create(Object.create(null)))).to.be.false;
        expect(lo.isPlainObject(Object.create(Object.create(null)), TYPES.Object)).to.be.false;
        expect(lo.isPlainObject(runInNewContext('({ a: 1 })'))).to.be.true;
        expect(lo.isPlainObject(Object.create({}))).to.be.false;
        expect(lo.isPlainObject(console)).to.be.false;
        expect(lo.isPlainObject(new fx.TestClass)).to.be.false;
        expect(lo.isPlainObject(runInNewContext('new (class Foo {})'))).to.be.false;
        expect(lo.isPlainObject(runInNewContext('[1]'))).to.be.false;
        expect(lo.isPlainObject([])).to.be.false;
        expect(lo.isPlainObject(fx.map)).to.be.false;
        expect(lo.isPlainObject(fx.fn)).to.be.false;
        expect(lo.isPlainObject(null)).to.be.false;
        // A resolved type can be passed to skip the lookup
        expect(lo.isPlainObject({}, TYPES.Object)).to.be.true;
        expect(lo.isPlainObject(Object.create(null), TYPES.Object)).to.be.true;
        expect(lo.isPlainObject(Object.create({}), TYPES.Object)).to.be.false;
        expect(lo.isPlainObject([], TYPES.Array)).to.be.false;
        // Safe as a callback (second argument is a key or index)
        expect([{}, [], Object.create(null), 1].filter(lo.isPlainObject).length).to.equal(2);
        expect(lo.filter(new Map([[{}, {}], [[], Object.create(null)]]), lo.isPlainObject).length).to.equal(2);
        // Plain arrays (not a subclass)
        class List extends Array {}
        expect(lo.isPlainArray([])).to.be.true;
        expect(lo.isPlainArray(runInNewContext('[1]'))).to.be.true;
        expect(lo.isPlainArray(new List())).to.be.false;
        expect(lo.isPlainArray(runInNewContext('new (class List extends Array {})'))).to.be.false;
        expect(lo.isPlainArray(Array.prototype)).to.be.false;
        expect(lo.isPlainArray(Object.setPrototypeOf([], null))).to.be.false;
        expect(lo.isPlainArray(Object.setPrototypeOf([], Object.create(Object.create(null))))).to.be.false;
        expect(lo.isPlainArray(new Uint8Array(1))).to.be.false;
        expect(lo.isPlainArray({ length: 0 })).to.be.false;
        expect(lo.isPlainArray('str')).to.be.false;
        expect(lo.isPlainArray(null)).to.be.false;
        expect(lo.isPlainArray([], TYPES.Array)).to.be.true;
        expect(lo.isPlainArray(new List(), TYPES.Array)).to.be.false;
        expect(lo.isPlainArray({}, TYPES.Object)).to.be.false;
        expect([[], {}, new List(), [1]].filter(lo.isPlainArray).length).to.equal(2);
        expect(lo.isObjectLike({})).to.be.true;
        expect(lo.isObjectLike(new fx.TestClass)).to.be.true;
        expect(lo.isObjectLike([])).to.be.true;
        expect(lo.isObjectLike(fx.map)).to.be.true;
        expect(lo.isObjectLike(null)).to.be.false;
        expect(lo.isObjectLike(fx.fn)).to.be.false;
        expect(lo.isObjectLike('str')).to.be.false;
    });

    it('get type by constructor', () => {
        expect(getCtorType(Promise)).to.equal(TYPES.Promise);
        expect(getCtorType(Boolean)).to.equal(TYPES.Boolean);
        expect(getCtorType(Date)).to.equal(TYPES.Date);
        expect(getCtorType(NaN)).to.equal(TYPES.NaN);
        expect(getCtorType(null)).to.equal(TYPES.Null);
        expect(getCtorType(undefined)).to.equal(TYPES.Undefined);
        expect(getCtorType(Error)).to.equal(TYPES.Error);
        expect(getCtorType(fx.Readable)).to.equal(TYPES.Readable);
    });

    // Toggle settings.addUnknownTypes and verify unknown user-defined subclasses
    // resolve to their own type (not the nearest registered parent)
    it('add unknown types', () => {
        settings.addUnknownTypes = true;
        // Get type by instance
        expect(getType(new fx.TestClass)).to.equal(TYPES.TestClass);
        expect(getType(new fx.TestSubClass)).to.equal(TYPES.TestSubClass);
        expect(getType(new fx.TestError)).to.equal(TYPES.TestError);
        expect(getType(new fx.TestSubError)).to.equal(TYPES.TestSubError);
        // Get type by constructor
        expect(getCtorType(fx.TestClass)).to.equal(TYPES.TestClass);
        expect(getCtorType(fx.TestSubClass)).to.equal(TYPES.TestSubClass);
        expect(getCtorType(fx.TestError)).to.equal(TYPES.TestError);
        expect(getCtorType(fx.TestSubError)).to.equal(TYPES.TestSubError);
        expect(getCtorType(fx.TestArray)).to.equal(TYPES.TestArray);
        settings.addUnknownTypes = false;
    });

    it('get type for exotic callables', () => {
        // Async/Generator functions
        expect(getType(async () => {})).to.equal(TYPES.AsyncFunction);
        expect(getType(function * () {})).to.equal(TYPES.GeneratorFunction);
        expect(getType(async function * () {})).to.equal(TYPES.AsyncGeneratorFunction);
        // Callables with non-Function constructor and no known toStringTag resolve to Function
        class Fn extends Function {}
        expect(getType(new Fn)).to.equal(TYPES.Function);
        // Cross-realm functions have a foreign Function constructor
        expect(getType(runInNewContext('(function () {})'))).to.equal(TYPES.Function);
        expect(getType(runInNewContext('(async () => {})'))).to.equal(TYPES.AsyncFunction);
        // Never return undefined
        expect(getType(new Fn)).to.not.be.undefined;
    });

    it('get type for extended spec types', () => {
        // Native error subtypes
        expect(getType(new TypeError)).to.equal(TYPES.TypeError);
        expect(getType(new RangeError)).to.equal(TYPES.RangeError);
        expect(getType(new SyntaxError)).to.equal(TYPES.SyntaxError);
        expect(getType(new AggregateError([]))).to.equal(TYPES.AggregateError);
        expect(isError(new TypeError)).to.be.true;
        // Binary and iterator additions
        expect(getType(new Float16Array(1))).to.equal(TYPES.Float16Array);
        expect(getType(''.matchAll(/(?:)/g))).to.equal(TYPES['RegExp String Iterator']);
        // Web platform types
        expect(getType(new TextEncoder)).to.equal(TYPES.TextEncoder);
        expect(getType(new AbortController)).to.equal(TYPES.AbortController);
        expect(getType(AbortSignal.abort())).to.equal(TYPES.AbortSignal);
        expect(getType(new Event('x'))).to.equal(TYPES.Event);
        expect(getType(new CustomEvent('x'))).to.equal(TYPES.CustomEvent);
        expect(getType(new DOMException)).to.equal(TYPES.DOMException);
        // MessagePort inherits EventTarget's toStringTag, but the constructor still resolves
        expect(getType(new MessageChannel().port1)).to.equal(TYPES.EventTarget);
        expect(getCtorType(MessagePort)).to.equal(TYPES.MessagePort);
        // Iterable collections
        expect(isCollection(new Float16Array(1))).to.be.true;
        expect(hasForEach(new Float16Array(1))).to.be.true;
        expect(isCollection(''.matchAll(/(?:)/g))).to.be.true;
    });

    it('cast to type', () => {
        expect(toType(Boolean, 1)).to.be.a('boolean');
        expect(toType(Array, 1)).to.be.an.instanceof(Array);
        expect(toType(fx.TestArray, 1)).to.be.an.instanceof(Array);
        expect(toType(fx.TestError, 1)).to.be.an.instanceof(Error);
        expect(toType(String, 1)).to.be.a('string');
        expect(toType(BigInt, 1)).to.be.a('bigint');
        expect(toType(Map, [[1, 2]])).to.be.an.instanceof(Map);
        expect(toType(Set, [1, 2])).to.be.an.instanceof(Set);
    });

    it('isType', () => {
        expect(isError(new Error)).to.be.true;
        expect(isError(new fx.TestError)).to.be.true;
    });

    it('is', () => {
        expect(lo.is).to.equal(Object.is);
        expect(lo.is(NaN, NaN)).to.be.true;
        expect(lo.is(0, -0)).to.be.false;
    });

    it('isClass', () => {
        expect(lo.isClass(fx.TestClass)).to.be.true;
        expect(lo.isClass(fx.TestSubClass)).to.be.true;
        expect(lo.isClass(fx.fn)).to.be.false;
        // Arrow functions have no prototype descriptor
        expect(lo.isClass(fx.arrow)).to.be.false;
    });

    it('toArray', () => {
        expect(toArray(null)).to.eql([]);
        expect(toArray(undefined)).to.eql([]);
        expect(toArray(1,2,3)).to.eql([1,2,3]);
        expect(toArray([1,2,3])).to.eql([1,2,3]);
        expect(toArray('123')).to.eql(['1','2','3']);
        expect(toArray('123', '123')).to.eql(['1','2','3','1','2','3']);
        expect(toArray({1: 1})).to.eql([{1: 1}]);
        expect(toArray({1: 1}, {2: 2})).to.eql([{1: 1}, {2: 2}]);
        expect(toArray(true)).to.eql([true]);
        expect(toArray(fx.set)).to.eql([1,2,3]);
        expect(toArray(fx.map)).to.eql([[1,2],[3,4]]);
    });

    it('toString', () => {
        expect(toString(null)).to.equal('');
        expect(toString(undefined)).to.equal('');
        expect(toString(NaN)).to.equal('NaN');
        expect(toString([1,2,3])).to.equal('1,2,3');
        expect(toString(true)).to.equal('true');
        expect(toString(123)).to.equal('123');
        expect(toString(BigInt(123))).to.equal('123');
        expect(toString(fx.buff)).to.equal('test');
        // Symbol coerces without throwing
        expect(toString(Symbol('x'))).to.equal('Symbol(x)');
        // Objects without meaningful toString fall back to tag
        expect(toString({1: 1, 2: 2})).to.equal('[object Object]');
        expect(toString(new (class Foo {}))).to.equal('[object Instance]');
        expect(toString(new WeakMap())).to.equal('[object WeakMap]');
        // Re-iterable collections render contents
        expect(toString(new Set([1, 2, 3]))).to.equal('1,2,3');
        expect(toString(new Map([['a', 1]]))).to.equal('a,1');
        // One-shot iterators are tagged (not consumed)
        let it = [1, 2, 3][Symbol.iterator]();
        expect(toString(it)).to.equal('[object Array Iterator]');
        expect(it.next().value).to.equal(1);
    });

    it('of', () => {
        expect(of([1,2,3])).to.eql([]);
        expect(of({1:1})).to.eql({});
        expect(of(10)).to.eql(0);
        expect(of(true)).to.equal(false);
        expect(of('test')).to.equal('');
        expect(of(new Set([1,2,3]))).to.eql(new Set());
        expect(of(new Map([[1,1],[2,2],[3,3]]))).to.eql(new Map());
        // Objects keep the same prototype
        let base = { inherit: 1 };
        let res = of(Object.assign(Object.create(base), { own: 1 }));
        expect(Object.getPrototypeOf(of({ 1: 1 }))).to.equal(Object.prototype);
        expect(Object.getPrototypeOf(of(Object.create(null)))).to.equal(null);
        expect(Object.getPrototypeOf(res)).to.equal(base);
        expect(Object.keys(res)).to.eql([]);
        expect(Object.getPrototypeOf(lo.transform(Object.create(null), lo.noop))).to.equal(null);
        // Instances of an unregistered constructor give a plain object
        let obj = new (class Foo {});
        expect(of(obj)).to.eql({});
        // A resolved type can be passed to skip the lookup
        expect(of([1], undefined, TYPES.Array)).to.eql([]);
        expect(Object.getPrototypeOf(of(Object.create(null), undefined, TYPES.Object))).to.equal(null);
        // Note: A non-type third argument is ignored (callback use)
        expect([[1], 'a'].map(of)).to.eql([[], '']);
        expect(lo.transform(obj, (acc, val, key) => {
            acc[key] = val;
        })).to.eql({ 0: obj });
    });

    it('isView, isBytes', () => {
        const { isView, isBytes } = lo;
        const buf = new ArrayBuffer(4);
        expect(isView(new Uint8Array(4))).to.be.true;
        expect(isView(new DataView(buf))).to.be.true;
        expect(isView(fx.buff)).to.be.true;
        expect(isView(buf)).to.be.false;
        expect(isBytes(new Uint8Array(4))).to.be.true;
        expect(isBytes(new DataView(buf))).to.be.true;
        expect(isBytes(buf)).to.be.true;
        expect(isBytes(new SharedArrayBuffer(4))).to.be.true;
        expect(isBytes([1, 2])).to.be.false;
        expect(isBytes('test')).to.be.false;
        expect(isBytes(null)).to.be.false;
    });

    it('web streams', () => {
        const rs = new ReadableStream();
        const ws = new WritableStream();
        const ts = new TransformStream();
        const pairs = [
            new CompressionStream('gzip'),
            new DecompressionStream('gzip'),
            new TextEncoderStream(),
            new TextDecoderStream()
        ];
        expect(getType(pairs[2])).to.equal(TYPES.TextEncoderStream);
        expect(getType(pairs[3])).to.equal(TYPES.TextDecoderStream);
        // Exact web types
        expect(lo.isReadableStream(rs)).to.be.true;
        expect(lo.isReadableStream(ts)).to.be.false;
        expect(lo.isReadableStream(fx.readable)).to.be.false;
        expect(lo.isWritableStream(ws)).to.be.true;
        expect(lo.isWritableStream(ts)).to.be.false;
        expect(lo.isTransformStream(ts)).to.be.true;
        expect(lo.isTransformStream(pairs[0])).to.be.false;
        // Direct capability
        expect(lo.isReadable(rs)).to.be.true;
        expect(lo.isReadable(ws)).to.be.false;
        expect(lo.isReadable(ts)).to.be.false;
        expect(lo.isWritable(ws)).to.be.true;
        expect(lo.isWritable(rs)).to.be.false;
        expect(lo.isWritable(ts)).to.be.false;
        // Pair types
        for (const obj of [ts, ...pairs]) {
            expect(lo.isStream(obj)).to.be.true;
            expect(lo.isTransform(obj)).to.be.true;
            expect(lo.isReadable(obj)).to.be.false;
            expect(lo.isReadableLike(obj)).to.be.true;
            expect(lo.isWritableLike(obj)).to.be.true;
            expect(lo.getReadable(obj)).to.equal(obj.readable);
            expect(lo.getWritable(obj)).to.equal(obj.writable);
        }
        expect(lo.isReadableLike(rs)).to.be.true;
        expect(lo.isReadableLike(ws)).to.be.false;
        expect(lo.isWritableLike(ws)).to.be.true;
        expect(lo.isWritableLike(rs)).to.be.false;
        expect(lo.getReadable(rs)).to.equal(rs);
        expect(lo.getReadable(ws)).to.be.undefined;
        expect(lo.getWritable(ws)).to.equal(ws);
        expect(lo.getWritable(rs)).to.be.undefined;
        // Non-streams
        for (const obj of [null, undefined, {}, [], 'test', fx.buff]) {
            expect(lo.isStream(obj)).to.be.false;
            expect(lo.isReadableLike(obj)).to.be.false;
            expect(lo.getReadable(obj)).to.be.undefined;
            expect(lo.getWritable(obj)).to.be.undefined;
        }
    });

    it('node streams', () => {
        const readable = new Readable();
        const writable = new Writable();
        const duplex = new Duplex();
        const transform = new Transform();
        const pass = new PassThrough();
        const file = createReadStream(import.meta.filename);
        file.destroy();
        class Sub extends Transform {}
        for (const obj of [readable, writable, duplex, transform, pass, file, new Stream(), new Sub()]) {
            expect(lo.isStream(obj)).to.be.true;
            expect(lo.isReadableStream(obj)).to.be.false;
            expect(lo.isTransformStream(obj)).to.be.false;
        }
        // Subtypes inherit flags from their registered parent
        for (const obj of [readable, duplex, transform, pass, file, new Sub()]) {
            expect(lo.isReadable(obj)).to.be.true;
            expect(lo.isReadableLike(obj)).to.be.true;
            expect(lo.getReadable(obj)).to.equal(obj);
        }
        for (const obj of [writable, duplex, transform, pass, new Sub()]) {
            expect(lo.isWritable(obj)).to.be.true;
            expect(lo.isWritableLike(obj)).to.be.true;
            expect(lo.getWritable(obj)).to.equal(obj);
        }
        expect(lo.isReadable(writable)).to.be.false;
        expect(lo.isWritable(readable)).to.be.false;
        expect(lo.isWritable(file)).to.be.false;
        expect(lo.isTransform(transform)).to.be.true;
        expect(lo.isTransform(pass)).to.be.true;
        expect(lo.isTransform(new Sub())).to.be.true;
        expect(lo.isTransform(duplex)).to.be.false;
        expect(lo.isDuplex(duplex)).to.be.true;
        expect(lo.isDuplex(transform)).to.be.true;
        expect(lo.isDuplex(pass)).to.be.true;
        expect(lo.isDuplex(new Sub())).to.be.true;
        expect(lo.isDuplex(readable)).to.be.false;
        expect(lo.isDuplex(writable)).to.be.false;
        expect(lo.isDuplex(new TransformStream())).to.be.false;
        expect(lo.isPassThrough(pass)).to.be.true;
        // Legacy base stream has no direction
        expect(lo.isReadable(new Stream())).to.be.false;
        expect(lo.isWritable(new Stream())).to.be.false;
    });

});
