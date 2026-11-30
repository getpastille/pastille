import {defineConfig} from 'vite';

// Serves the DOM palette to the end-to-end tests (playwright.config.ts) on a fixed port.
export default defineConfig({
    clearScreen: false,
    server: {port: 1420, strictPort: true},
    build: {target: 'es2022', outDir: 'dist'},
});
