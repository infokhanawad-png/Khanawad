// Copies the backend's runnable sources to dist/ — the tree the deploy ships.
// No bundler: the service runs as plain CommonJS with its packages staged
// beside it (dependencies: 'external' on the service's build adapter).
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const out = path.join(root, 'dist');

fs.rmSync(out, { recursive: true, force: true });
fs.cpSync(path.join(root, 'src'), out, { recursive: true });
console.log('backend built to dist/');
