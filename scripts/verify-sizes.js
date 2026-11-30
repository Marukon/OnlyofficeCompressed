const fs = require('node:fs');
const path = require('node:path');

const FILE_BYTES = 25_000_000;
const FILE_COUNT = 20_000;
const STORAGE_BYTES = 5_000_000_000;
const root = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const skip = new Set(['.git', 'node_modules', '__pycache__', '_build']);
const files = [];

function scan(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) scan(file);
    else if (entry.isFile()) files.push({ name: path.relative(root, file), bytes: fs.statSync(file).size });
    else throw new Error('部署目录中含有非常规文件：' + file);
  }
}

scan(root);
files.sort((a, b) => b.bytes - a.bytes);
const total = files.reduce((sum, file) => sum + file.bytes, 0);
console.log(`${files.length} 个文件，合计 ${total.toLocaleString('en-US')} 字节。`);
for (const { name, bytes } of files.slice(0, 5)) console.log(`${bytes.toLocaleString('en-US')} B  ${name}`);
const oversized = files.filter(({ bytes }) => bytes > FILE_BYTES);
if (oversized.length || files.length > FILE_COUNT || total > STORAGE_BYTES) {
  for (const { name, bytes } of oversized) console.error(`文件超限：${name} (${bytes} B)`);
  if (files.length > FILE_COUNT) console.error(`文件数上限：${FILE_COUNT}`);
  if (total > STORAGE_BYTES) console.error(`项目超出站点总存储上限：${STORAGE_BYTES} B`);
  process.exitCode = 1;
} else {
  console.log('通过 EdgeOne Pages 文件大小与文件数量检查。');
}
