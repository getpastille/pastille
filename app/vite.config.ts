import {defineConfig} from 'vite';

// Tauri sert l'interface en local ; port fixe pour `tauri dev`.
export default defineConfig({
    clearScreen: false,
    server: {port: 1420, strictPort: true},
    build: {target: 'es2022', outDir: 'dist'},
});
