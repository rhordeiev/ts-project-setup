import { createConfig } from './eslint/index.mjs';

export default createConfig({
    typedFiles: [],
    jsFiles: ['**/*.{js,mjs,cjs}'],
    nodeFiles: ['**/*.{js,mjs,cjs}'],
});
