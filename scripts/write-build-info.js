const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
let commit = process.env.GITHUB_SHA || '';
if (!commit) {
  try { commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(); }
  catch { commit = 'development'; }
}

fs.writeFileSync(path.join(root, 'build-info.json'), JSON.stringify({
  version: pkg.version,
  commit,
  builtAt: new Date().toISOString()
}, null, 2));
