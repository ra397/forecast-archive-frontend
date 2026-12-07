import { defineConfig } from 'vite'

export default defineConfig({
    server: {
        proxy: {
            '/ifis2025': 'https://ifis.iowafloodcenter.org',
            '/api/riversensor': 'https://hydroiowa.org'
        }
    }
});