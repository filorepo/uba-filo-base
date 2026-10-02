// Requires an open, isolated playwright-cli browser and the documented audio cache.
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync} = require('node:child_process');
const cli = process.argv[2] || process.env.PLAYWRIGHT_CLI || 'playwright-cli';
const script = fs.readFileSync(path.resolve(__dirname, process.argv[3] || 'browser_smoke.js'), 'utf8')
  .replaceAll('http://127.0.0.1:8765', process.env.UBA_TEST_ORIGIN || 'http://127.0.0.1:8765');
const result = spawnSync(cli, ['run-code', script], {encoding:'utf8', timeout:120000});
const match = (result.stdout || '').match(/### Result\n([\s\S]*?)(?=\n### |$)/);
const output = match ? '### Result\n' + match[1] : (result.stdout || '').slice(-4000);
process.stdout.write(output);
if (result.stderr) process.stderr.write(result.stderr);
if (result.error) console.error(result.error.message);
let payload;
try { payload = JSON.parse(output.split('### Result\n')[1]?.trim()); } catch {}
process.exit(result.status || !payload || payload.failure ? 1 : 0);
