import { GlobError } from '../lib/errors.js';
import { expandBraces, Glob } from '../lib/glob.js';
import { escapeGlob } from '../lib/util.js';

// Pattern, path, expected, opts
const match = [
    // Star
    ['*', 'a.js', true],
    ['*', 'a/b.js', false],
    ['*.js', 'a.js', true],
    ['*.js', 'a.ts', false],
    ['a*c', 'abc', true],
    ['a*c', 'ac', true],
    ['a**c', 'abc', true],
    ['a**c', 'a/c', false],
    ['*/*.js', 'a/b.js', true],
    ['*/*.js', 'a/b/c.js', false],
    // Globstar
    ['**', 'a', true],
    ['**', 'a/b/c', true],
    ['**/*.js', 'c.js', true],
    ['**/*.js', 'a/b/c.js', true],
    ['**/*.js', 'a/b/c.ts', false],
    ['a/**', 'a', true],
    ['a/**', 'a/b/c', true],
    ['a/**', 'b/c', false],
    ['a/**/c', 'a/c', true],
    ['a/**/c', 'a/b/b/c', true],
    ['a/**/c', 'a/b/b/d', false],
    ['a/**/**/c', 'a/b/c', true],
    ['**/a/**/a/**/b', 'a/a/a/a/a/a/a/a/a/a/c', false],
    ['**/a/**/a/**/b', 'x/a/y/a/z/b', true],
    // Question mark
    ['?.js', 'a.js', true],
    ['?.js', 'ab.js', false],
    ['a?c', 'a/c', false],
    // Classes
    ['[abc].js', 'a.js', true],
    ['[abc].js', 'd.js', false],
    ['[!abc].js', 'd.js', true],
    ['[^abc].js', 'd.js', true],
    ['[!abc].js', 'a.js', false],
    ['[a-c].js', 'b.js', true],
    ['[a-c].js', 'd.js', false],
    ['[]].js', '].js', true],
    ['[\\]a].js', '].js', true],
    ['[a\\-c].js', '-.js', true],
    ['[a\\-c].js', 'b.js', false],
    ['[abc', '[abc', true],
    ['a[b/c]d', 'a[b/c]d', true],
    // Braces
    ['{a,b}.js', 'a.js', true],
    ['{a,b}.js', 'c.js', false],
    ['a.{js,ts}', 'a.ts', true],
    ['a{b,{c,d}}.js', 'ad.js', true],
    ['a{,b}.js', 'a.js', true],
    ['a{1..5}.js', 'a3.js', true],
    ['a{1..5}.js', 'a6.js', false],
    ['a{5..1}.js', 'a3.js', true],
    ['{a..c}.js', 'b.js', true],
    ['{a/b,c}/d', 'a/b/d', true],
    ['{a/b,c}/d', 'c/d', true],
    ['{a}.js', '{a}.js', true],
    ['{a.js', '{a.js', true],
    ['[{,}].js', ',.js', true],
    // Escapes
    ['a\\*b', 'a*b', true],
    ['a\\*b', 'axb', false],
    ['\\!a', '!a', true],
    ['a\\{b,c\\}', 'a{b,c}', true],
    ['a\\?', 'a?', true],
    // Literals and regex chars
    ['a.js', 'a.js', true],
    ['a.js', 'axjs', false],
    ['a+(b).js', 'a+(b).js', false, { throws: true }],
    ['(a|b).js', '(a|b).js', true],
    ['(a|b).js', 'a.js', false],
    ['a$^.js', 'a$^.js', true],
    // Normalization
    ['./a/b', 'a/b', true],
    ['a/b', './a/b', true],
    ['a//b', 'a/b', true],
    ['a/b/', 'a/b', true],
    ['a/b', 'a/b/', true],
    ['../a/*', '../a/b', true],
    ['../a/*', 'a/b', false],
    // Absolute
    ['/a/**', '/a/b', true],
    ['/a/**', 'a/b', false],
    ['a/**', '/a/b', true],
    ['**/b', '/a/b', true],
    // Dot files
    ['*', '.env', false],
    ['*', '.env', true, { dot: true }],
    ['.*', '.env', true],
    ['\\.*', '.env', true],
    ['**/*.js', 'a/.x/c.js', false],
    ['**/*.js', 'a/.x/c.js', true, { dot: true }],
    ['**/.x/*.js', 'a/.x/c.js', true],
    ['a/**', 'a/.git/config', false],
    ['a/**', 'a/.git/config', true, { dot: true }],
    ['[.]env', '.env', false],
    ['?env', '.env', false],
    // Case
    ['a.js', 'A.js', false],
    ['a.js', 'A.js', true, { nocase: true }],
    ['*.JS', 'a.js', true, { nocase: true }],
    ['SRC/*.js', 'src/a.js', true, { nocase: true }]
];

// Patterns, path, expected
const lists = [
    [['assets/js/**', '!assets/js/templates.js', 'lib/rpc.js'], 'assets/js/app.js', true],
    [['assets/js/**', '!assets/js/templates.js', 'lib/rpc.js'], 'assets/js/templates.js', false],
    [['assets/js/**', '!assets/js/templates.js', 'lib/rpc.js'], 'lib/rpc.js', true],
    [['assets/js/**', '!assets/js/templates.js', 'lib/rpc.js'], 'lib/other.js', false],
    [['!assets/js/templates.js', 'assets/js/**'], 'assets/js/templates.js', false],
    [['**', '!**/node_modules'], 'a/node_modules/b/c.js', false],
    [['**', '!**/node_modules'], 'a/b/c.js', true],
    [['**', '!*.{md,txt}'], 'a.md', false],
    [['!*.md'], 'a.md', false],
    [['!*.md'], 'a.js', true],
    [[], 'a.js', true]
];

// Patterns, dir, expected
const partial = [
    [['src/**/*.js'], '', true],
    [['src/**/*.js'], 'src', true],
    [['src/**/*.js'], 'src/a/b', true],
    [['src/**/*.js'], 'lib', false],
    [['src/*.js'], 'src', true],
    [['src/*.js'], 'src/a', false],
    [['src/*/c/*.js'], 'src/a', true],
    [['src/*/c/*.js'], 'src/a/b', false],
    [['a/b'], 'a', true],
    [['a/b'], 'a/b', false],
    [['**/*.js'], 'a/.git', false],
    [['**/*.js', '!**/node_modules'], 'a/node_modules', false],
    [['**/*.js', '!**/node_modules'], 'a/lib', true]
];

describe('Glob', () => {

    it('match patterns', () => {
        for (let [pattern, path, expected, opts={}] of match) {
            let { throws, ...rest } = opts;
            let msg = `${pattern} ~ ${path}`;
            if (throws) {
                expect(() => new Glob(pattern, rest), msg).to.throw(GlobError);
            } else {
                expect(new Glob(pattern, rest).match(path), msg).to.equal(expected);
            }
        }
    });

    it('match pattern lists with negation', () => {
        for (let [patterns, path, expected] of lists) {
            let msg = `${patterns.join(', ')} ~ ${path}`;
            expect(new Glob(patterns).match(path), msg).to.equal(expected);
        }
    });

    it('partial match directories', () => {
        for (let [patterns, dir, expected] of partial) {
            let msg = `${patterns.join(', ')} ~ ${dir}`;
            expect(new Glob(patterns).partial(dir), msg).to.equal(expected);
        }
    });

    it('ignore option', () => {
        let glob = new Glob('**/*.js', { ignore: ['**/node_modules', 'dist/**'] });
        expect(glob.match('a/b.js')).to.be.true;
        expect(glob.match('node_modules/a/b.js')).to.be.false;
        expect(glob.match('dist/b.js')).to.be.false;
        expect(glob.ignored('a/node_modules')).to.be.true;
        expect(glob.ignored('a/lib')).to.be.false;
    });

    it('options as first argument', () => {
        let glob = new Glob({ src: ['**/*.js', '!lib'], ignore: 'dist', dot: true });
        expect(glob.match('a/.b/c.js')).to.be.true;
        expect(glob.match('lib/c.js')).to.be.false;
        expect(glob.match('dist/c.js')).to.be.false;
        expect(new Glob('*.md', { src: '*.js' }).match('a.md')).to.be.true;
        expect(new Glob(undefined, { src: '*.js' }).match('a.md')).to.be.false;
    });

    it('bases', () => {
        let glob = new Glob(['assets/js/**', '!assets/js/templates.js', 'lib/rpc.js', '**/*.md', '/usr/{a,b}/*', 'assets/js/*.ts']);
        expect(glob.bases).to.eql(['assets/js', 'lib/rpc.js', '', '/usr/a', '/usr/b']);
        expect(glob.include.map(pat => pat.glob)).to.eql([true, false, true, true, true, true]);
    });

    it('expand braces', () => {
        expect(expandBraces('a')).to.eql(['a']);
        expect(expandBraces('{a,b}')).to.eql(['a', 'b']);
        expect(expandBraces('{a,b}{1,2}')).to.eql(['a1', 'a2', 'b1', 'b2']);
        expect(expandBraces('a{b,{c,d}}e')).to.eql(['abe', 'ace', 'ade']);
        expect(expandBraces('{1..3}')).to.eql(['1', '2', '3']);
        expect(expandBraces('{-1..1}')).to.eql(['-1', '0', '1']);
        expect(expandBraces('{{a,b}}')).to.eql(['{a}', '{b}']);
        expect(expandBraces('\\{a,b}')).to.eql(['\\{a,b}']);
    });

    it('escape plain paths', () => {
        let paths = ['a+(b)', 'me@(home)', 'x!(y)', 'q?(z)', 'p*(1)', 'plain(1)', '[a]{b,c}*', '!a', 'a\\b'];
        for (let path of paths) {
            let glob = new Glob(Glob.escape(path));
            expect(glob.match(path), path).to.be.true;
            expect(glob.match(path + 'x'), path).to.be.false;
            expect(glob.include[0].glob, path).to.be.false;
            expect(escapeGlob(path)).to.equal(Glob.escape(path));
        }
    });

    it('type and factory', () => {
        let glob = lo.glob('*.js', { dot: true });
        expect(glob).to.be.instanceof(Glob);
        expect(glob.match('.a.js')).to.be.true;
        expect(lo.getType(glob)).to.equal(lo.TYPES.Glob);
        expect(lo.isObject(glob)).to.be.false;
        expect(lo.toArray(glob)).to.eql([glob]);
    });

    it('throw on unsupported syntax', () => {
        expect(() => new Glob('!(a).js')).to.not.throw();
        expect(() => new Glob('*.!(json)')).to.throw(GlobError);
        expect(() => new Glob('@(a|b).js')).to.throw(GlobError);
        expect(() => new Glob('*(a|b).js')).to.throw(GlobError);
        expect(() => new Glob('?(a).js')).to.throw(GlobError);
        expect(() => new Glob('[[:alpha:]].js')).to.throw(GlobError);
        expect(() => new Glob('[z-a].js')).to.throw(GlobError);
        expect(() => new Glob('{1..99999999}')).to.throw(GlobError);
        expect(() => new Glob([1])).to.throw(GlobError);
    });

});
