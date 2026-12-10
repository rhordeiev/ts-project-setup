#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKAGE_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
    let dir = process.cwd();
    let reactFlag = null;
    let reactCompiler = true;
    let phpFlag = null;
    let existingFlag = null;
    let force = false;

    for (let index = 0; index < argv.length; index += 1) {
        const arg = argv[index];

        if (arg === '--dir' && argv[index + 1]) {
            dir = resolve(argv[index + 1]);
            index += 1;
            continue;
        }

        if (arg === '--react') {
            reactFlag = true;
            continue;
        }

        if (arg === '--no-react') {
            reactFlag = false;
            continue;
        }

        if (arg === '--no-react-compiler') {
            reactCompiler = false;
            continue;
        }

        if (arg === '--php') {
            phpFlag = true;
            continue;
        }

        if (arg === '--no-php') {
            phpFlag = false;
            continue;
        }

        if (arg === '--existing') {
            existingFlag = true;
            continue;
        }

        if (arg === '--force') {
            force = true;
        }
    }

    return { dir, reactFlag, reactCompiler, phpFlag, existingFlag, force };
}

function readJsonIfExists(filePath) {
    if (!existsSync(filePath)) {
        return null;
    }

    return JSON.parse(readFileSync(filePath, 'utf8'));
}

function hasDependency(pkg, name) {
    if (!pkg) {
        return false;
    }

    return Boolean(pkg.dependencies?.[name] || pkg.devDependencies?.[name]);
}

function writeFileIfNeeded({ filePath, content, force }) {
    if (existsSync(filePath) && !force) {
        return 'skipped';
    }

    writeFileSync(filePath, content);

    return 'written';
}

function buildEslintConfig({ react, reactCompiler }) {
    const configLines = ['    tsconfigRootDir: import.meta.dirname,'];

    if (react) {
        configLines.push('    react: true,');

        if (!reactCompiler) {
            configLines.push('    reactCompiler: false,');
        }
    }

    return [
        "import { createConfig } from 'project-config/eslint';",
        '',
        'export default createConfig({',
        ...configLines,
        '});',
        '',
    ].join('\n');
}

function updateTsconfig({ dir, react, force }) {
    const tsconfigPath = join(dir, 'tsconfig.json');
    const baseExtends = react
        ? 'project-config/tsconfig/react.json'
        : 'project-config/tsconfig/base.json';
    const existing = readJsonIfExists(tsconfigPath);

    if (existing && !force) {
        return 'skipped';
    }

    const next = existing
        ? {
              ...existing,
              extends: baseExtends,
          }
        : {
              extends: baseExtends,
              include: ['src/**/*.ts', ...(react ? ['src/**/*.tsx'] : [])],
          };

    writeFileSync(tsconfigPath, `${JSON.stringify(next, null, 4)}\n`);

    return 'written';
}

function updatePackageScripts(dir) {
    const packagePath = join(dir, 'package.json');
    const pkg = readJsonIfExists(packagePath);

    if (!pkg) {
        return false;
    }

    const scripts = { ...(pkg.scripts ?? {}) };
    let changed = false;

    for (const [name, command] of [
        ['check:types', 'tsc --noEmit'],
        ['check:lint', 'eslint .'],
        ['check:format', 'prettier --check .'],
        ['fix:format', 'prettier --write .'],
    ]) {
        if (!scripts[name]) {
            scripts[name] = command;
            changed = true;
        }
    }

    if (!changed) {
        return false;
    }

    writeFileSync(packagePath, `${JSON.stringify({ ...pkg, scripts }, null, 4)}\n`);

    return true;
}

function hasComposerDependency(composer, name) {
    if (!composer) {
        return false;
    }

    return Boolean(composer.require?.[name] || composer['require-dev']?.[name]);
}

function buildPhpstanConfig({ isLaravel, hasStrictRules, hasBaseline }) {
    const includes = [];

    if (isLaravel) {
        includes.push('    - vendor/larastan/larastan/extension.neon');
    }

    if (hasStrictRules) {
        includes.push('    - vendor/phpstan/phpstan-strict-rules/rules.neon');
    }

    if (hasBaseline) {
        includes.push('    - phpstan-baseline.neon');
    }

    const lines = [];

    if (includes.length > 0) {
        lines.push('includes:', ...includes, '');
    }

    lines.push('parameters:', '    level: 9', '    reportUnmatchedIgnoredErrors: true');

    if (isLaravel && hasStrictRules) {
        lines.push('    strictRules:', '        dynamicCallOnStaticMethod: false');
    }

    lines.push('    paths:', `        - ${isLaravel ? 'app' : 'src'}`, '');

    return lines.join('\n');
}

function initPhp({ dir, composer, existing, force }) {
    const isLaravel =
        hasComposerDependency(composer, 'laravel/framework') ||
        hasComposerDependency(composer, 'larastan/larastan');
    const hasStrictRules = hasComposerDependency(composer, 'phpstan/phpstan-strict-rules');
    const pintContent = readFileSync(join(PACKAGE_ROOT, 'php/pint.json'), 'utf8');
    const pint = writeFileIfNeeded({
        filePath: join(dir, 'pint.json'),
        content: pintContent,
        force,
    });
    const phpstanPath = join(dir, 'phpstan.neon');
    const phpstan = writeFileIfNeeded({
        filePath: phpstanPath,
        content: buildPhpstanConfig({ isLaravel, hasStrictRules, hasBaseline: false }),
        force,
    });
    let phpstanBaselined = false;
    const phpstanBin = join(dir, 'vendor/bin/phpstan');

    if (existing && phpstan === 'written' && existsSync(phpstanBin)) {
        const generate = spawnSync(
            phpstanBin,
            ['analyse', '--generate-baseline', '--no-progress'],
            { cwd: dir, encoding: 'utf8' },
        );

        if (generate.status === 0 && existsSync(join(dir, 'phpstan-baseline.neon'))) {
            writeFileSync(
                phpstanPath,
                buildPhpstanConfig({ isLaravel, hasStrictRules, hasBaseline: true }),
            );
            phpstanBaselined = true;
        }
    }

    return {
        pint,
        phpstan,
        phpstanBaselined,
        needsPhpstanStrictRules: !hasStrictRules,
    };
}

export function initProject(options) {
    const { dir, reactFlag, reactCompiler, phpFlag, existingFlag, force } = options;
    const pkg = readJsonIfExists(join(dir, 'package.json'));
    const composer = readJsonIfExists(join(dir, 'composer.json'));
    const react = reactFlag ?? hasDependency(pkg, 'react');
    const php = phpFlag ?? Boolean(composer);
    const hasExistingCode =
        existsSync(join(dir, 'src')) ||
        existsSync(join(dir, 'app')) ||
        existsSync(join(dir, 'resources/js')) ||
        existsSync(join(dir, 'eslint.config.mjs')) ||
        existsSync(join(dir, 'eslint.config.js'));
    const existing = existingFlag ?? hasExistingCode;
    const results = {
        eslint: writeFileIfNeeded({
            filePath: join(dir, 'eslint.config.mjs'),
            content: buildEslintConfig({ react, reactCompiler }),
            force,
        }),
        prettier: writeFileIfNeeded({
            filePath: join(dir, '.prettierrc.mjs'),
            content: "import config from 'project-config/prettier';\n\nexport default config;\n",
            force,
        }),
        tsconfig: updateTsconfig({ dir, react, force }),
        scriptsUpdated: updatePackageScripts(dir),
        suppressed: false,
        needsReactCompiler:
            react && reactCompiler && !hasDependency(pkg, 'babel-plugin-react-compiler'),
        ...(php ? { php: initPhp({ dir, composer, existing, force }) } : {}),
    };
    const eslintBin = join(dir, 'node_modules/.bin/eslint');

    if (existing && existsSync(eslintBin)) {
        const suppress = spawnSync(eslintBin, ['--suppress-all', '.'], {
            cwd: dir,
            encoding: 'utf8',
        });

        results.suppressed = suppress.status === 0;
    }

    return results;
}

function main() {
    const argv = process.argv.slice(2);
    const command = argv[0];

    if (command && command !== 'init' && !command.startsWith('--')) {
        console.error(`Unknown command: ${command}. Use: project-config init`);
        process.exit(1);
    }

    const args = command === 'init' ? argv.slice(1) : argv;
    const options = parseArgs(args);
    const results = initProject(options);

    console.log('project-config init complete:', results);

    if (results.needsReactCompiler) {
        console.log(
            'Install React Compiler: bun add -D babel-plugin-react-compiler (then enable it in Vite/Babel).',
        );
    }

    if (results.php?.needsPhpstanStrictRules) {
        console.log(
            'Install strict PHPStan rules: composer require --dev phpstan/phpstan-strict-rules',
        );
    }
}

if (import.meta.url === `file://${process.argv[1]}`) {
    main();
}
