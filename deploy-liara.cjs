// One-command Liara deploy from this machine.
// GitHub Actions runners stall when uploading to Liara, so the deploy runs locally:
//   npm run deploy
// Token is read from LIARA_API_TOKEN or from ~/.speakflow-liara-token.
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = __dirname;
const version = fs.readFileSync(path.join(root, 'version.txt'), 'utf8').trim();
const tokenFile = path.join(os.homedir(), '.speakflow-liara-token');

let token = (process.env.LIARA_API_TOKEN || '').trim();
if (!token && fs.existsSync(tokenFile)) token = fs.readFileSync(tokenFile, 'utf8').trim();
if (!token) {
  console.error('Liara token not found.');
  console.error(`Put your Liara API key in ${tokenFile} (one line, nothing else) or set LIARA_API_TOKEN.`);
  process.exit(1);
}

const isWin = process.platform === 'win32';
const result = spawnSync(
  isWin ? 'npx.cmd' : 'npx',
  ['-y', '@liara/cli@9.7.0', 'deploy', '--api-token', token, '--path', root, '--no-app-logs', '-m', `Deploy v${version} from local machine`],
  { stdio: 'inherit', shell: isWin }
);
if (result.status !== 0) process.exit(result.status || 1);

(async () => {
  for (let i = 1; i <= 18; i++) {
    try {
      const res = await fetch('https://speakflow.ir/version.txt?t=' + Date.now(), { cache: 'no-store' });
      const got = (await res.text()).trim();
      console.log(`verify ${i}: live=${got} want=${version}`);
      if (got === version) {
        console.log(`OK: speakflow.ir is serving version ${version}`);
        process.exit(0);
      }
    } catch (err) {
      console.log('verify error:', err.message);
    }
    await new Promise(r => setTimeout(r, 10000));
  }
  console.error('Live version on speakflow.ir still differs from version.txt');
  process.exit(1);
})();
