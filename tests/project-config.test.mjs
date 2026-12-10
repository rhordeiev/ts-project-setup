import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, describe, expect, it } from 'bun:test';
import { ESLint } from 'eslint';

import { initProject } from '../bin/init.mjs';
import { createConfig } from '../eslint/index.mjs';

const tempDirs = [];

function makeTempDir() {
    const dir = mkdtempSync(join(tmpdir(), 'project-config-test-'));

    tempDirs.push(dir);

    return dir;
}

afterEach(() => {
    for (const dir of tempDirs.splice(0)) {
        rmSync(dir, { recursive: true, force: true });
    }
});

describe('project-config eslint preset', () => {
    it('flags unsafe casts, non-exhaustive switches, and manual React memoization', async () => {
        const dir = makeTempDir();

        writeFileSync(
            join(dir, 'tsconfig.json'),
            JSON.stringify({
                compilerOptions: {
                    strict: true,
                    target: 'ES2022',
                    module: 'ESNext',
                    moduleResolution: 'Bundler',
                    jsx: 'react-jsx',
                },
                include: ['sample.ts'],
            }),
        );

        const samplePath = join(dir, 'sample.ts');

        writeFileSync(
            samplePath,
            [
                "import { useMemo } from 'react';",
                '',
                "type Mode = 'a' | 'b';",
                '',
                'export function bad(input: unknown, mode: Mode): string {',
                '    const text = input as string;',
                '    const wrapped = { text } as { text: string };',
                '    const memoized = useMemo(() => wrapped.text, [wrapped.text]);',
                '',
                '    switch (mode) {',
                "        case 'a':",
                '            return memoized;',
                '    }',
                '}',
                '',
            ].join('\n'),
        );

        const eslint = new ESLint({
            cwd: dir,
            overrideConfigFile: true,
            overrideConfig: createConfig({
                tsconfigRootDir: dir,
                react: true,
                typedFiles: ['**/*.ts'],
            }),
        });
        const [result] = await eslint.lintFiles([samplePath]);
        const ruleIds = new Set(result.messages.map((message) => message.ruleId));

        expect(ruleIds.has('@typescript-eslint/no-unsafe-type-assertion')).toBe(true);
        expect(ruleIds.has('@typescript-eslint/consistent-type-assertions')).toBe(true);
        expect(ruleIds.has('@typescript-eslint/switch-exhaustiveness-check')).toBe(true);
        expect(ruleIds.has('no-restricted-imports')).toBe(true);
    });

    it('passes clean exhaustive switches, template numbers, and void arrow shorthands', async () => {
        const dir = makeTempDir();

        writeFileSync(
            join(dir, 'tsconfig.json'),
            JSON.stringify({
                compilerOptions: {
                    strict: true,
                    target: 'ES2022',
                    module: 'ESNext',
                    moduleResolution: 'Bundler',
                },
                include: ['clean.ts'],
            }),
        );

        const cleanPath = join(dir, 'clean.ts');

        writeFileSync(
            cleanPath,
            [
                "type Mode = { kind: 'a'; count: number } | { kind: 'b'; label: string };",
                '',
                'export function describeMode(mode: Mode): string {',
                '    switch (mode.kind) {',
                "        case 'a':",
                '            return `${mode.count}px`;',
                "        case 'b':",
                '            return mode.label;',
                '    }',
                '}',
                '',
                'export function runLater(task: () => void): () => void {',
                '    return () => task();',
                '}',
                '',
            ].join('\n'),
        );

        const eslint = new ESLint({
            cwd: dir,
            overrideConfigFile: true,
            overrideConfig: createConfig({
                tsconfigRootDir: dir,
                typedFiles: ['**/*.ts'],
            }),
        });
        const [result] = await eslint.lintFiles([cleanPath]);

        expect(result.messages).toEqual([]);
    });
});

describe('project-config init', () => {
    it('scaffolds a new React project with React Compiler enabled by default', () => {
        const dir = makeTempDir();

        writeFileSync(
            join(dir, 'package.json'),
            JSON.stringify({ name: 'demo', dependencies: { react: '^19.0.0' } }, null, 4),
        );

        const result = initProject({
            dir,
            reactFlag: null,
            reactCompiler: true,
            existingFlag: false,
            force: false,
        });

        expect(result.eslint).toBe('written');
        expect(result.prettier).toBe('written');
        expect(result.tsconfig).toBe('written');
        expect(result.scriptsUpdated).toBe(true);
        expect(result.needsReactCompiler).toBe(true);
        expect(readFileSync(join(dir, 'eslint.config.mjs'), 'utf8')).toContain('react: true');
        expect(JSON.parse(readFileSync(join(dir, 'tsconfig.json'), 'utf8')).extends).toBe(
            'project-config/tsconfig/react.json',
        );
    });

    it('preserves existing tsconfig compilerOptions when upgrading with --force', () => {
        const dir = makeTempDir();

        writeFileSync(
            join(dir, 'tsconfig.json'),
            JSON.stringify({ compilerOptions: { paths: { '@/*': ['./src/*'] } } }, null, 4),
        );

        initProject({
            dir,
            reactFlag: false,
            reactCompiler: true,
            existingFlag: true,
            force: true,
        });

        const updated = JSON.parse(readFileSync(join(dir, 'tsconfig.json'), 'utf8'));

        expect(updated.extends).toBe('project-config/tsconfig/base.json');
        expect(updated.compilerOptions.paths).toEqual({ '@/*': ['./src/*'] });
    });

    it('scaffolds pint.json and level 9 phpstan.neon for Laravel projects', () => {
        const dir = makeTempDir();

        writeFileSync(
            join(dir, 'composer.json'),
            JSON.stringify({
                require: { 'laravel/framework': '^13.0' },
                'require-dev': { 'phpstan/phpstan-strict-rules': '^2.0' },
            }),
        );

        const result = initProject({
            dir,
            reactFlag: false,
            reactCompiler: true,
            phpFlag: null,
            existingFlag: false,
            force: false,
        });

        expect(result.php.pint).toBe('written');
        expect(result.php.phpstan).toBe('written');
        expect(result.php.needsPhpstanStrictRules).toBe(false);
        expect(JSON.parse(readFileSync(join(dir, 'pint.json'), 'utf8')).rules).toEqual({
            declare_strict_types: true,
        });

        const phpstan = readFileSync(join(dir, 'phpstan.neon'), 'utf8');

        expect(phpstan).toContain('vendor/larastan/larastan/extension.neon');
        expect(phpstan).toContain('vendor/phpstan/phpstan-strict-rules/rules.neon');
        expect(phpstan).toContain('level: 9');
        expect(phpstan).toContain('dynamicCallOnStaticMethod: false');
    });
});
