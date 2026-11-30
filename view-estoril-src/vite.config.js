// A página mora em fredavelar.com.br/view-estoril/: o build sai pronto na pasta view-estoril/ da raiz do site.
import { defineConfig } from 'vite';

export default defineConfig({
  base: '/view-estoril/',
  build: {
    outDir: '../view-estoril',
    emptyOutDir: true,
  },
});
