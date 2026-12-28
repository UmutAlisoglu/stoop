// npm start: serve the shot and open it in a Chrome or Edge window that is told to use the fast GPU.
// On laptops with two GPUs a normal browser window often runs WebGL on the integrated one, which is far too slow here.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve, url } from './serve.mjs';

const stop = await serve();
const P = process.env, browser = [P.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', (P.LOCALAPPDATA || '') + '/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((p) => p && existsSync(p));
if (!browser) { console.log('No Chrome or Edge found. Open ' + url + ' yourself, Ctrl+C stops the server.'); } else {
  console.log('Opening ' + url + '  (space: pause, arrows: step a frame, R: restart, F11: full screen). Close the window to stop.');
  const w = spawn(browser, ['--app=' + url + (process.argv[2] || ''), '--force_high_performance_gpu', '--user-data-dir=' + join(tmpdir(), 'stoop-player'), '--no-first-run', '--no-default-browser-check', '--start-maximized'], { stdio: 'ignore' });
  w.on('exit', () => { stop(); process.exit(0); });
}
process.on('SIGINT', () => { stop(); process.exit(0); });
