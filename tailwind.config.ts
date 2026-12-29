import type { Config } from 'tailwindcss';
const config: Config = { content: ['./app/**/*.{js,ts,jsx,tsx,mdx}'], theme: { extend: { fontFamily: { cairo: ['Cairo', 'sans-serif'] }, colors: { aqua: { 50: '#effcf9', 100: '#d5f5ed', 500: '#13a98e', 600: '#0d8b77', 700: '#0b6d60', 800: '#10564e', 900: '#103f3b' } }, boxShadow: { soft: '0 12px 40px rgba(15, 55, 48, .08)' } } }, plugins: [] };
export default config;
