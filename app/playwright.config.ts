import {defineConfig, devices} from '@playwright/test';

/** The interface in Chromium, the Rust side replaced by e2e/fake-backend.ts. */
export default defineConfig({
    testDir: 'e2e',
    fullyParallel: true,
    // Each worker is a whole browser: on a laptop, more of them starve the rest of the machine.
    workers: process.env.CI ? undefined : 2,
    reporter: process.env.CI ? 'github' : 'list',
    use: {
        baseURL: 'http://localhost:1420',
        viewport: {width: 360, height: 480},
        trace: 'retain-on-failure',
    },
    projects: [
        {
            name: 'light',
            use: {
                ...devices['Desktop Chrome'], viewport: {width: 360, height: 480}, colorScheme: 'light',
                ...(process.env.PW_CHANNEL ? {channel: process.env.PW_CHANNEL} : {}),
            },
        },
    ],
    webServer: {
        command: 'npx vite --port 1420 --strictPort',
        url: 'http://localhost:1420/e2e/index.html',
        reuseExistingServer: !process.env.CI,
    },
});
