import { mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const PORT = 4613;
const mac = process.platform === 'darwin';
/** On a Mac, Firefox will not start unless it can make its folder under the home directory, so it gets a home of its own. */
const home = join(tmpdir(), 'portfolio-firefox');
mkdirSync(join(home, 'Library/Application Support'), { recursive: true });

export default defineConfig({
	testDir: 'test',
	fullyParallel: true,
	// Every window draws the whole workshop. More of them at once, and Firefox falls behind.
	workers: 3,
	timeout: 60_000,
	expect: { timeout: 15_000 },
	reporter: 'list',
	use: { baseURL: `http://localhost:${PORT}` },
	webServer: { command: `npx vite preview --port ${PORT} --strictPort`, port: PORT },
	projects: [
		{
			name: 'chromium',
			use: {
				viewport: { width: 1440, height: 900 },
				channel: 'chromium',
				launchOptions: { args: ['--enable-gpu', '--ignore-gpu-blocklist', ...(mac ? ['--use-angle=metal'] : [])] }
			}
		},
		{ name: 'phone', use: { ...devices['iPhone 15'] } },
		{
			name: 'firefox',
			use: {
				browserName: 'firefox',
				viewport: { width: 1440, height: 900 },
				launchOptions: { env: { ...process.env, CFFIXED_USER_HOME: home } as Record<string, string> }
			}
		}
	]
});
