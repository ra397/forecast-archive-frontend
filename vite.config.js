import { defineConfig } from 'vite'

export default defineConfig({
    base: '/hydrograph-archives/',
    server: {
        proxy: {
            '/ifis2025': 'https://ifis.iowafloodcenter.org',
            '/api/riversensor': 'https://hydroiowa.org'
        }
    }
});