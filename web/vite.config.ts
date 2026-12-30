import { defineConfig } from 'vite';

// Both servers are for local use only. In operation, a web server delivers dist/
// and forwards /api in the same way as this proxy.
const server = {
  port: Number(process.env['PORT'] ?? 8080),
  strictPort: true,
  proxy: {
    '/api': {
      target: process.env['API_PROXY_TARGET'] ?? 'http://localhost:3001',
      rewrite: (path: string) => path.replace(/^\/api/, ''),
    },
  },
};

export default defineConfig({ server, preview: server });
