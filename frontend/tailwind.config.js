/** @type {import('tailwindcss').Config} */
export default {
	content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
	theme: {
		extend: {
			colors: {
				ink: '#212529',
				paper: '#ffffff',
				brand: {
					DEFAULT: '#264653',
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
					booked: '#264653',
					waiting: '#e36414',
					inside: '#2f4858',
					done: '#2a9d8e',
					closed: '#6c757d',
				},
			},
			fontFamily: {
				sans: ['Roboto', 'ui-sans-serif', 'sans-serif'],
				display: ['Roboto', 'ui-sans-serif', 'sans-serif'],
			},
			boxShadow: {
				soft: '0 1px 2px rgb(33 37 41 / 4%), 0 10px 28px rgb(38 70 83 / 8%)',
			},
			borderRadius: {
				panel: '14px',
			},
		},
	},
	plugins: [],
}
