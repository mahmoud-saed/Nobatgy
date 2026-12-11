/** @type {import('tailwindcss').Config} */
export default {
	content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
	theme: {
		extend: {
			colors: {
				ink: '#212529',
				paper: '#ffffff',
				brand: {
					DEFAULT: '#001427',
					deep: '#2f4858',
					muted: '#3d5a63',
				},
				accent: {
					DEFAULT: '#e36414',
					soft: '#f4a261',
				},
				surface: {
					DEFAULT: '#f4f6f7',
					raised: '#ffffff',
					line: '#e3e8ea',
					muted: '#eef2f3',
				},
				queue: {
					booked: '#001427',
					waiting: '#e36414',
					inside: '#2f4858',
					done: '#2a9d8e',
					closed: '#6c757d',
				},
				success: {
					DEFAULT: '#2a9d8e',
					surface: '#e7f6f2',
					text: '#1d6f64',
				},
				warning: {
					DEFAULT: '#e36414',
					surface: '#fff1e8',
					text: '#b84d0f',
				},
				danger: {
					DEFAULT: '#c44b3a',
					surface: '#fceeed',
					text: '#9a3a2e',
				},
				info: {
					DEFAULT: '#2f4858',
					surface: '#eef3f5',
					text: '#2f4858',
				},
			},
			fontFamily: {
				sans: ['Geist', 'IBM Plex Sans Arabic', 'ui-sans-serif', 'system-ui', 'sans-serif'],
				mono: ['Geist Mono', 'ui-monospace', 'monospace'],
			},
			boxShadow: {
				soft: '0 1px 2px rgb(33 37 41 / 4%), 0 8px 24px rgb(0 20 39 / 6%)',
			},
			borderRadius: {
				panel: '12px',
			},
			transitionTimingFunction: {
				out: 'cubic-bezier(0.22, 1, 0.36, 1)',
			},
		},
	},
	plugins: [],
}
