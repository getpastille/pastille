import {defineConfig} from 'vite';

// Tauri sert l'interface en local ; port fixe pour `tauri dev`.
export default defineConfig({
    clearScreen: false,
    server: {port: 1420, strictPort: true},
    // Two pages: the palette, and the bubble shown after a capture.
    build: {target: 'es2022', outDir: 'dist', rollupOptions: {input: {main: 'index.html', toast: 'toast.html'}}},
});
