export default {
    semi: true,
    singleQuote: true,
    jsxSingleQuote: false,
    tabWidth: 4,
    useTabs: false,
    printWidth: 100,
    trailingComma: 'all',
    arrowParens: 'always',
    endOfLine: 'lf',
    overrides: [
        {
            files: ['*.yml', '*.yaml'],
            options: {
                tabWidth: 2,
            },
        },
    ],
};
