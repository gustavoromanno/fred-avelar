// A página mora em fredavelar.com.br/upside/: o build sai pronto na pasta upside/ da raiz do site.
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/upside/',
  build: { outDir: '../upside', emptyOutDir: true },
});
