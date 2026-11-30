const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const out = path.resolve(process.argv[2] || path.join(root, '_build', 'pages'));
const release = fs.readFileSync(path.join(root, 'assets/js/release.js'), 'utf8');
const match = release.match(/DOCS_API = '\.\/(v[\d.]+)\/web-apps\/apps\/api\/documents\/api\.js';/);
const converter = release.match(/X2T_WORKER = '\.\/(x2t\/[\d.-]+)\/x2t\.worker\.js';/);
if (!match || !converter) throw new Error('无法确定 ONLYOFFICE 和 x2t 运行时目录。');
const entries = [
  'index.html', 'favicon.ico', 'edgeone.json', '_headers',
  'assets/css/site.min.css', 'assets/fonts', 'assets/js/app.min.js',
  'assets/js/chunk.min.js', 'assets/js/editor-runtime.min.js', converter[1], match[1],
];
for (const entry of entries) {
  const source = path.join(root, entry);
  fs.accessSync(source, fs.constants.R_OK);
  const rel = path.relative(source, out);
  if (!rel || (!path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep))) {
    throw new Error('输出目录不能位于发布源内：' + source);
  }
}
if (fs.existsSync(out)) throw new Error('输出目录已存在，请指定新目录：' + out);
fs.mkdirSync(out, { recursive: true });
for (const entry of entries) {
  const from = path.join(root, entry);
  const to = path.join(out, entry);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.cpSync(from, to, { recursive: true, filter: file => !file.endsWith('.tpl') && !file.endsWith('/build.txt') && !file.endsWith('\\build.txt') });
}
const result = spawnSync(process.execPath, [path.join(__dirname, 'verify-sizes.js'), out], { stdio: 'inherit' });
if (result.error) throw result.error;
if (result.status !== 0) process.exit(result.status || 1);
console.log('Pages 输出目录：' + out);
