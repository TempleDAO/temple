import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import svgr from 'vite-plugin-svgr';
import path from 'path';

const plugins = [
  react({
    babel: {
      plugins: ['babel-plugin-styled-components'],
    },
  }),
  svgr(),
];

// https://vitejs.dev/config/
export default defineConfig({
  plugins,
  build: {
    rollupOptions: {
      // https://github.com/TanStack/query/issues/5175
      onwarn(warning, warn) {
        if (warning.code === 'MODULE_LEVEL_DIRECTIVE') {
          return;
        }
        warn(warning);
      },
    },
    // https://github.com/vitejs/vite/issues/15378
    assetsInlineLimit: (file) => {
      return !file.endsWith('.svg');
    },
  },
  define: {
    // WalletLink requires process to be a global.
    'process.env': {},
  },
  resolve: {
    alias: {
      process: 'process',
      util: 'util',
      components: path.resolve(__dirname, 'src/components'),
      providers: path.resolve(__dirname, 'src/providers'),
      assets: path.resolve(__dirname, 'src/assets'),
      styles: path.resolve(__dirname, 'src/styles'),
      utils: path.resolve(__dirname, 'src/utils'),
      hooks: path.resolve(__dirname, 'src/hooks'),
      services: path.resolve(__dirname, 'src/services'),
      enums: path.resolve(__dirname, 'src/enums'),
      types: path.resolve(__dirname, 'src/types'),
      constants: path.resolve(__dirname, 'src/constants'),
    },
  },
  envPrefix: 'VITE',
  server: {
    port: 3000,
  },
});
