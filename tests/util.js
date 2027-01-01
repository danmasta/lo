import { deburr, eachLine, escapeGlob, escapeRegExp, format, inspectLite, mapLine, pad, padLeft, padLine, padLineLeft, padLineRight, padRight, split, trim, trimLeft, trimRight } from '../lib/util.js';

describe('Util', () => {

    it('flat', () => {
        expect(lo.flat([1,[2,[3]]])).to.eql([1,2,3]);
    });

    it('compact', () => {
        expect(lo.compact([1,null,2,undefined,3])).to.eql([1,2,3]);
    });

    it('flatCompact', () => {
        expect(lo.flatCompact([1,null,[2,null,[3,undefined]]])).to.eql([1,2,3]);
    });

    it('concat', () => {
        expect(lo.concat(1,2,3)).to.eql([1,2,3]);
        expect(lo.concat([1,2],[3,4])).to.eql([1,2,3,4]);
    });

    it('keys', () => {
        expect(lo.keys(fx.arr1)).to.eql(['0','1','2']);
        expect(lo.keys(fx.obj2)).to.eql(['1','2']);
    });

    it('join', () => {
        expect(lo.join(fx.arr1)).to.eql('1,2,3');
        expect(lo.join(fx.arr1, '')).to.eql('123');
        expect(lo.join(fx.obj1)).to.eql('');
    });

    it('split', () => {
        let str1 = '1|2|3';
        let strz = 'zero length';
        let strp = '--param "quoted match"';
        expect(split(str1, '|')).to.eql(['1','2','3']);
        expect(split(str1, /[|]+/)).to.eql(['1','2','3']);
        expect(split(str1, '|', { limit: 1 })).to.eql(['1','2|3']);
        expect(split(str1, /\|/, { limit: 1 })).to.eql(['1','2|3']);
        expect(split(' 1 | 2 | 3 ', '|', { trim: true })).to.eql(['1','2','3']);
        expect(split(strz, /\b/)).to.eql(['zero', ' ', 'length']);
        expect(split(strz, /\b/, { trim: 1 })).to.eql(['zero', 'length']);
        expect(split(strz, /\b/, { trim: 1, compact: 0 })).to.eql(['zero', '', 'length']);
        expect(split(strp, /\s/, { quotes: 0 })).to.eql(['--param', '"quoted', 'match"']);
        expect(split(strp, /\s/, { quotes: 1 })).to.eql(['--param', '"quoted match"']);
        expect(split(strp, /\s/, { quotes: 1, quote: "'" })).to.eql(['--param', '"quoted', 'match"']);
        expect(split(strp, /\s/, { quotes: 1, extract: 1 })).to.eql(['--param', 'quoted match']);
        expect(split(strp, ' ', { quotes: 1, extract: 1 })).to.eql(['--param', 'quoted match']);
        expect(split('split', '')).to.eql(['s','p','l','i','t']);
        expect(split('split', /(?:)/)).to.eql(['s','p','l','i','t']);
        expect(split('split', /.*/, { compact: 0 })).to.eql(['','']);
        expect(split('split "chars"', '', { quotes :1 })).to.eql(['s','p','l','i','t',' ','"chars"']);
        expect(split('split "chars"', '', { quotes: 1, extract: 1, trim: 1 })).to.eql(['s','p','l','i','t','chars']);
    });

    it('deburr', () => {
        expect(deburr('Açaí')).to.equal('Acai');
        expect(deburr('Crème Brûlée')).to.equal('Creme Brulee');
        expect(deburr('Thành phố Hồ Chí Minh')).to.equal('Thanh pho Ho Chi Minh');
    });

    it('pad', () => {
        let str = 'test';
        expect(pad(str, 6)).to.equal(' test ');
        expect(pad(str, 7)).to.equal(' test  ');
        expect(padLeft(str, 6)).to.equal('  test');
        expect(padRight(str, 6)).to.equal('test  ');
    });

    it('trim', () => {
        let str = ' test ';
        expect(trim(str)).to.equal('test');
        expect(trimLeft(str)).to.equal('test ');
        expect(trimRight(str)).to.equal(' test');
    });

    it ('eachLine', () => {
        let res = [];
        eachLine('1\r\n2\r3\n4', val => {
            res.push(val);
        });
        expect(res).to.eql(['1','2','3','4']);
    });

    it ('mapLine', () => {
        let res = mapLine('1\n2\n3', val => {
            return val*2;
        });
        expect(res).to.eql([2,4,6]);
    });

    it ('padLine', () => {
        let str = '1\n2\n3';
        expect(padLine(str, 2)).to.equal('1\n 2 \n 3 ');
        expect(padLine(str, 2, { head: 1, inclusive: 0 })).to.equal(' 1 \n 2 \n 3 ');
    });

    it ('padLineLeft', () => {
        let str = '1\n2\n3';
        expect(padLineLeft(str, 2)).to.equal('1\n  2\n  3');
        expect(padLineLeft(str, 2, { head: 1, char: '*' })).to.equal('**1\n**2\n**3');
    });

    it ('padLineRight', () => {
        let str = '1\n2\n3';
        expect(padLineRight(str, 2)).to.equal('1\n2  \n3  ');
        expect(padLineRight(str, 2, { head: 1 })).to.equal('1  \n2  \n3  ');
    });

    it('inspectLite', () => {
        expect(inspectLite({ a: 1, b: 2 })).to.equal('{ a: 1, b: 2 }');
        expect(inspectLite({})).to.equal('{}');
        class Foo {}
        expect(inspectLite(Object.assign(new Foo(), { a: 1 }))).to.equal('{ a: 1 }');
        expect(inspectLite({ a: new Foo() })).to.equal('{ a: [Instance] }');
        // Nested containers collapse to [Type] tag (single-level)
        expect(inspectLite({ a: { b: 1 }, c: [1, 2] })).to.equal('{ a: [Object], c: [Array] }');
        expect(inspectLite(new Set([1, 2, 3]))).to.equal('Set(3) { 1, 2, 3 }');
        expect(inspectLite(new Set())).to.equal('Set(0) {}');
        expect(inspectLite(new Map([['a', 1], ['b', 2]]))).to.equal('Map(2) { a => 1, b => 2 }');
        expect(inspectLite(function foo () {})).to.equal('[Function: foo]');
        expect(inspectLite(() => {})).to.equal('[Function (anonymous)]');
        // Leaf types delegate to toString
        expect(inspectLite(42)).to.equal('42');
        expect(inspectLite([1, 2, 3])).to.equal('1,2,3');
        // Negative zero keeps its sign
        expect(inspectLite(-0)).to.equal('-0');
        expect(inspectLite(0)).to.equal('0');
        expect(inspectLite({ a: -0, b: 0 })).to.equal('{ a: -0, b: 0 }');
        expect(inspectLite(new Set([1, -0.5]))).to.equal('Set(2) { 1, -0.5 }');
    });

    it('format', () => {
        // Format uses inspectLite for %s by default
        expect(format('%s', { a: 1 })).to.equal('{ a: 1 }');
        expect(format('%s', new Map([['a', 1]]))).to.equal('Map(1) { a => 1 }');
        expect(format('%s = %d', 'x', 42)).to.equal('x = 42');
        // JSON specifier replaces circular references only
        let shared = { x: 1 };
        expect(format('%j', { a: shared, b: shared, list: [shared, shared] })).to.equal('{"a":{"x":1},"b":{"x":1},"list":[{"x":1},{"x":1}]}');
        let cyc = { name: 'c' };
        cyc.self = cyc;
        cyc.kids = [{ parent: cyc }, { parent: cyc }];
        expect(format('%j', cyc)).to.equal('{"name":"c","self":"[Circular]","kids":[{"parent":"[Circular]"},{"parent":"[Circular]"}]}');
        let deep = { a: { b: {} } };
        deep.a.b.top = deep;
        deep.a.b.mid = deep.a;
        deep.z = deep.a.b;
        expect(format('%j', deep)).to.equal('{"a":{"b":{"top":"[Circular]","mid":"[Circular]"}},"z":{"top":"[Circular]","mid":{"b":"[Circular]"}}}');
        expect(format('%j', { d: new Date(0), o: { toJSON: () => ({ a: shared, b: shared }) } })).to.equal('{"d":"1970-01-01T00:00:00.000Z","o":{"a":{"x":1},"b":{"x":1}}}');
        expect(format('%j', [shared, shared, null, 'a'])).to.equal('[{"x":1},{"x":1},null,"a"]');
        // Number specifiers, expected values match node util.format
        // Note: Except bigint, which has no n suffix for d and i
        // Specifier, value, expected
        let nums = [
            ['%d', 42, '42'],
            ['%d', 3.7, '3.7'],
            ['%d', '42', '42'],
            ['%d', '42px', 'NaN'],
            ['%d', '0x10', '16'],
            ['%d', null, '0'],
            ['%d', true, '1'],
            ['%d', 10n, '10'],
            ['%d', 2n ** 64n, '18446744073709551616'],
            ['%d', Symbol('a'), 'NaN'],
            ['%d', -0, '-0'],
            ['%d', 0, '0'],
            ['%i', 42, '42'],
            ['%i', 3.7, '3'],
            ['%i', -3.7, '-3'],
            ['%i', '42px', '42'],
            ['%i', '1.5abc', '1'],
            ['%i', '1e3', '1'],
            ['%i', '0x10', '16'],
            ['%i', 'abc', 'NaN'],
            ['%i', null, 'NaN'],
            ['%i', true, 'NaN'],
            ['%i', '', 'NaN'],
            ['%i', 10n, '10'],
            ['%i', 2n ** 64n, '18446744073709551616'],
            ['%i', Symbol('a'), 'NaN'],
            ['%i', -0.5, '-0'],
            ['%i', -0, '0'],
            ['%f', 3.7, '3.7'],
            ['%f', '42px', '42'],
            ['%f', '1.5abc', '1.5'],
            ['%f', '0x10', '0'],
            ['%f', '1e3', '1000'],
            ['%f', null, 'NaN'],
            ['%f', true, 'NaN'],
            ['%f', '', 'NaN'],
            ['%f', 10n, '10'],
            ['%f', Symbol('a'), 'NaN'],
            ['%f', '-0', '-0'],
            ['%f', -0, '0'],
            ['%s', -0, '-0'],
            ['%s', 0, '0']
        ];
        for (let [str, val, res] of nums) {
            expect(format(str, val), str + ' ' + typeof val).to.equal(res);
        }
    });

    it('escapeGlob', () => {
        expect(escapeGlob('a/b.js')).to.equal('a/b.js');
        expect(escapeGlob('a*?[b]{c}!(d)\\')).to.equal('a\\*\\?\\[b\\]\\{c\\}\\!\\(d)\\\\');
        expect(escapeGlob()).to.equal('');
        expect(escapeGlob(1)).to.equal('1');
    });

    it('escapeRegExp', () => {
        let str = '\\^$.*+?()[]{}|/-';
        expect(escapeRegExp('abc')).to.equal('abc');
        expect(escapeRegExp('a.b')).to.equal('a\\.b');
        expect(escapeRegExp('a-b')).to.equal('a\\x2db');
        for (let flags of ['', 'i', 'u', 'v']) {
            expect(new RegExp('^' + escapeRegExp(str) + '$', flags).test(str)).to.be.true;
            expect(new RegExp('^[' + escapeRegExp(str) + ']+$', flags).test(str)).to.be.true;
            expect(new RegExp('^[' + escapeRegExp('a-c') + ']+$', flags).test('b')).to.be.false;
        }
    });

});
