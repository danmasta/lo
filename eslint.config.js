import js from '@eslint/js';

// Disallow spaces around = in default values
// Applies to default params and destructuring defaults: (a=1, { b=2 }={})
export const defaultSpacing = {
    meta: {
        type: 'layout',
        fixable: 'whitespace',
        schema: [],
        messages: {
            spacing: 'Unexpected space around = in default value'
        }
    },
    create (context) {
        let source = context.sourceCode;
        return {
            AssignmentPattern (node) {
                let eq = source.getTokenBefore(node.right, token => token.value === '=');
                let before = source.getTokenBefore(eq);
                let after = source.getTokenAfter(eq);
                if (before.range[1] !== eq.range[0] || eq.range[1] !== after.range[0]) {
                    context.report({
                        node,
                        loc: eq.loc,
                        messageId: 'spacing',
                        fix: fixer => fixer.replaceTextRange([before.range[1], after.range[0]], '=')
                    });
                }
            }
        };
    }
};

// Note: Flat config (v9+)
export const config = [
    {
        ignores: [
            'coverage/**',
            'docs/build/**',
            'docs/.docusaurus/**'
        ]
    },
    js.configs.recommended,
    {
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module'
        },
        plugins: {
            lo: {
                rules: {
                    'default-spacing': defaultSpacing
                }
            }
        },
        rules: {
            'lo/default-spacing': ['error'],
            'indent': ['error', 4, { 'SwitchCase': 1 }],
            'linebreak-style': ['error', 'unix'],
            'quotes': ['error', 'single', { 'avoidEscape': true, 'allowTemplateLiterals': true }],
            'semi': ['error', 'always'],
            'no-console': ['warn'],
            'no-control-regex': ['off'],
            'no-undef': ['off'],
            'no-unused-vars': [1],
            'no-useless-escape': ['off'],
            'space-before-function-paren': ['error', 'always'],
            'keyword-spacing': ['error', { 'before': true, 'after': true }],
            'space-before-blocks': ['error', 'always'],
            'generator-star-spacing': ['error', { 'before': true, 'after': true }],
            'yield-star-spacing': ['error', 'both']
        }
    },
    {
        files: ['tests/**'],
        rules: {
            'no-sparse-arrays': ['off']
        }
    }
];

export default [
    ...config,
    {
        files: ['polyfill/**', 'lib/node.js'],
        rules: {
            'no-unused-vars': [1, { 'args': 'none' }]
        }
    }
];
