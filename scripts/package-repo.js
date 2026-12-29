const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const output = path.join(root, 'dist', 'repo-main.zip');
fs.mkdirSync(path.dirname(output), { recursive: true });
execFileSync('git', ['archive', '--format=zip', `--output=${output}`, 'HEAD'], { cwd: root, stdio: 'inherit' });
console.log(`Packaged repository snapshot: ${output}`);
