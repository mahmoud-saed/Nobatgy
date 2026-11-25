import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react'
import proxyOptions from './proxyOptions.js';

// https://vitejs.dev/config/
export default defineConfig({
	plugins: [react()],
	server: {
		port: 8080,
		host: '0.0.0.0',
		strictPort: true,
		proxy: proxyOptions,
		headers: {
			'Cache-Control': 'no-store, no-cache, must-revalidate',
			Pragma: 'no-cache',
		},
		watch: {
			// Docker/WSL volume mounts often miss native inotify events
			usePolling: true,
			interval: 800,
		},
	},
	resolve: {
		alias: {
			'@': path.resolve(__dirname, 'src')
		}
	},
	build: {
		outDir: '../nobatgy/public/frontend',
		emptyOutDir: true,
		target: 'es2015',
	},
});
