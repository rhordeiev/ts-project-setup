# ts-project-setup

Shared TypeScript, ESLint 9 flat config, Prettier, and React Compiler defaults.

## Install

```bash
bun add -D git+ssh://git@github.com/rhordeiev/ts-project-setup.git eslint prettier typescript
```

For React projects (React Compiler is enabled by default):

```bash
bun add -D babel-plugin-react-compiler
```

## Setup

New project:

```bash
bunx ts-project-setup init
```

Existing project (overwrites lint/prettier/tsconfig wiring and baselines existing lint hits into `eslint-suppressions.json`):

```bash
bunx ts-project-setup init --existing --force
```

Pass `--react` to enable React Compiler rules explicitly (auto-detected when `react` is in `package.json`), or `--no-react-compiler` to allow manual `useMemo`/`useCallback`/`memo`.
