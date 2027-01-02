import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import svgr from 'vite-plugin-svgr';
import path from 'path';

// Rollup leaves a dependency that a CommonJS package doesn't declare as a bare
// import, which no browser can load.
const failOnExternalImports: Plugin = {
  name: 'fail-on-external-imports',
  apply: 'build',
  generateBundle(_options, bundle) {
    const importersOf = (id: string) => this.getModuleInfo(id)?.importers ?? [];
    for (const output of Object.values(bundle)) {
      if (output.type !== 'chunk') continue;
      for (const id of [...output.imports, ...output.dynamicImports]) {
        if (id in bundle) continue;
        // Rollup's CommonJS plugin puts a virtual module, named with a leading
        // NUL, between the import and the package's own file.
        const importers = importersOf(id).flatMap((importer) =>
          importer.startsWith('\0') ? importersOf(importer) : importer
        );
        this.error(
          `${output.fileName} still imports ${id}, from ${importers.join(', ')}. If a package doesn't list it as a dependency, add it to packageExtensions in pnpm-workspace.yaml.`
        );
      }
    }
  },
};

const plugins = [
  react({
    babel: {
      plugins: ['babel-plugin-styled-components'],
    },
  }),
  svgr(),
  failOnExternalImports,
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
        // Vite replaces a Node built-in, such as `events`, with an empty module
        // and only warns.
        if (warning.message.includes('externalized for browser')) {
          throw new Error(warning.message);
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
