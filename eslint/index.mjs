import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import prettier from 'eslint-config-prettier';
import importX from 'eslint-plugin-import-x';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const DEFAULT_IGNORES = [
    '**/node_modules/**',
    '**/vendor/**',
    '**/dist/**',
    '**/build/**',
    '**/coverage/**',
    'public/build/**',
    'bootstrap/cache/**',
    'bootstrap/ssr/**',
    'storage/**',
    '.next/**',
    '.nuxt/**',
    '.agents/**',
    '.claude/**',
    '.codex/**',
    '.gemini/**',
    '.idea/**',
];

const DEFAULT_NODE_FILES = [
    '*.config.{js,mjs,cjs,ts}',
    'scripts/**/*.{js,mjs,cjs,ts}',
    'bin/**/*.{js,mjs,cjs,ts}',
];

export const codeSyntaxRules = [
    {
        selector: 'CallExpression[callee.property.name="forEach"]',
        message: 'Use for...of for iteration or map/filter for a transformation.',
    },
    {
        selector: 'IfStatement[alternate.type="IfStatement"]',
        message: 'Use early returns or a typed lookup map instead of else-if chains.',
    },
    {
        selector: 'ExportAllDeclaration, ExportNamedDeclaration[source]',
        message: 'Import from the module that defines the symbol; no barrel files.',
    },
    {
        selector: 'ReturnStatement > AwaitExpression',
        message: 'Assign the awaited result to a meaningful variable before returning it.',
    },
];

export const manualMemoizationImport = {
    name: 'react',
    importNames: ['useMemo', 'useCallback', 'memo'],
    message:
        'React Compiler memoizes components. Add manual memoization only for a measured need, and record it in eslint-suppressions.json.',
};

export const strictTypescriptRules = {
    '@typescript-eslint/no-explicit-any': 'error',
    '@typescript-eslint/consistent-type-imports': 'error',
    '@typescript-eslint/consistent-type-definitions': ['error', 'interface'],
    '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        {
            considerDefaultExhaustiveForUnions: false,
            requireDefaultForNonUnion: true,
        },
    ],
    '@typescript-eslint/no-unsafe-type-assertion': 'error',
    '@typescript-eslint/consistent-type-assertions': [
        'error',
        {
            assertionStyle: 'as',
            objectLiteralTypeAssertions: 'never',
        },
    ],
    '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],
    '@typescript-eslint/restrict-template-expressions': [
        'error',
        { allowNumber: true, allowBoolean: true },
    ],
    '@typescript-eslint/no-unused-vars': [
        'error',
        {
            argsIgnorePattern: '^_',
            ignoreRestSiblings: true,
        },
    ],
    '@typescript-eslint/ban-ts-comment': [
        'error',
        {
            'ts-ignore': true,
            'ts-expect-error': true,
            'ts-nocheck': true,
            'ts-check': false,
        },
    ],
    '@typescript-eslint/no-floating-promises': ['error', { ignoreVoid: false }],
    '@typescript-eslint/return-await': ['error', 'in-try-catch'],
};

export function createConfig(options = {}) {
    const {
        ignores = [],
        typedFiles = ['**/*.{ts,tsx}'],
        jsFiles = ['**/*.{js,mjs,cjs}'],
        appFiles = ['**/*.{js,jsx,ts,tsx}'],
        nodeFiles = DEFAULT_NODE_FILES,
        tsconfigRootDir = process.cwd(),
        react = false,
        reactCompiler = react,
        browser = react,
        maxParams = 2,
        extra = [],
    } = options;
    const allFiles = [...jsFiles, ...typedFiles];
    const blocks = [
        {
            ignores: [...DEFAULT_IGNORES, ...ignores],
        },
        {
            files: allFiles,
            extends: [js.configs.recommended],
            linterOptions: {
                noInlineConfig: true,
                reportUnusedDisableDirectives: 'error',
            },
            rules: {
                'no-var': 'error',
                'prefer-const': 'error',
                'object-shorthand': 'error',
                'prefer-template': 'error',
                'prefer-destructuring': ['error', { object: true, array: false }],
                eqeqeq: ['error', 'always'],
                curly: ['error', 'all'],
                'no-debugger': 'error',
                'no-useless-rename': 'error',
                'no-useless-computed-key': 'error',
                'no-console': 'error',
                'no-alert': 'error',
                'max-params': ['error', maxParams],
                'no-restricted-syntax': ['error', ...codeSyntaxRules],
            },
        },
        {
            files: allFiles,
            plugins: {
                'import-x': importX,
            },
            rules: {
                'import-x/no-duplicates': 'error',
                'import-x/order': [
                    'error',
                    {
                        groups: [
                            'builtin',
                            'external',
                            'internal',
                            'parent',
                            'sibling',
                            'index',
                            'type',
                        ],
                        'newlines-between': 'always',
                        alphabetize: { order: 'asc', caseInsensitive: true },
                    },
                ],
            },
        },
    ];

    if (typedFiles.length > 0) {
        blocks.push({
            files: typedFiles,
            extends: [tseslint.configs.strictTypeChecked],
            languageOptions: {
                parserOptions: {
                    projectService: true,
                    tsconfigRootDir,
                },
            },
            rules: strictTypescriptRules,
        });
    }

    if (browser || react) {
        const reactRules = react
            ? {
                  ...reactHooks.configs.flat.recommended.rules,
                  'react-hooks/exhaustive-deps': 'error',
                  ...(reactCompiler
                      ? { 'no-restricted-imports': ['error', { paths: [manualMemoizationImport] }] }
                      : {}),
              }
            : {};

        blocks.push({
            files: appFiles,
            languageOptions: {
                globals: browser ? globals.browser : globals.node,
            },
            ...(react ? { plugins: { 'react-hooks': reactHooks } } : {}),
            rules: reactRules,
        });
    }

    blocks.push(
        {
            files: nodeFiles,
            languageOptions: {
                globals: globals.node,
            },
            rules: {
                'no-console': 'off',
            },
        },
        ...extra,
        prettier,
        { rules: { curly: ['error', 'all'] } },
        {
            files: allFiles,
            plugins: {
                '@stylistic': stylistic,
            },
            rules: {
                '@stylistic/padding-line-between-statements': [
                    'error',
                    { blankLine: 'always', prev: '*', next: 'if' },
                    { blankLine: 'always', prev: 'if', next: '*' },
                    { blankLine: 'always', prev: '*', next: 'for' },
                    { blankLine: 'always', prev: '*', next: 'return' },
                ],
            },
        },
    );

    return tseslint.config(...blocks);
}

export default createConfig;
