# project-config

Shared TypeScript, ESLint 9 flat config, Prettier, and React Compiler defaults.

## Install

```bash
bun add -D git+ssh://git@github.com/rhordeiev/project-config.git eslint prettier typescript
```

For React projects (React Compiler is enabled by default):

```bash
bun add -D babel-plugin-react-compiler
```

## Setup

New project:

```bash
bunx project-config init
```

Existing project (overwrites lint/prettier/tsconfig wiring and baselines existing lint hits into `eslint-suppressions.json`):

```bash
bunx project-config init --existing --force
```

Pass `--react` to enable React Compiler rules explicitly (auto-detected when `react` is in `package.json`), `--no-react-compiler` to allow manual `useMemo`/`useCallback`/`memo`, or `--php` to scaffold `pint.json` and PHPStan level 9 (`phpstan.neon`, auto-detected when `composer.json` exists).

For PHP/Laravel strict rules:

```bash
composer require --dev phpstan/phpstan-strict-rules
```
