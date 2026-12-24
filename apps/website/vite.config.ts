import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { releases } from './releases';

export default defineConfig({
  plugins: [{
    name:'glass-renderer',
    enforce:'pre',
    resolveId(source, importer){
      if(source==='./engine' && importer?.replaceAll('\\','/').includes('/visuals/controls/'))
        return fileURLToPath(new URL('./src/glass-engine.ts',import.meta.url));
    }
  },react(), tailwindcss(), {
    name: 'windows-download',
    configureServer(server) { server.middlewares.use(releases); },
    configurePreviewServer(server) { server.middlewares.use(releases); },
  }],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
});
