import { fileURLToPath } from 'node:url';
import { defineConfig, normalizePath } from 'vite';
import { viteStaticCopy } from 'vite-plugin-static-copy';

const pdfAssets = ['cmaps', 'iccs', 'standard_fonts', 'wasm'];
const ocrLanguages = ['eng', 'ind', 'spa', 'fra', 'deu'];
const packagePath = packageName => fileURLToPath(new URL(`./node_modules/${packageName}`, import.meta.url));

const staticAssets = [
  ...pdfAssets.map(directory => ({
    src: normalizePath(packagePath(`pdfjs-dist/${directory}`)),
    dest: 'pdf-assets',
  })),
  {
    src: normalizePath(packagePath('tesseract.js/dist/worker.min.js')),
    dest: 'tesseract-assets',
  },
  {
    src: normalizePath(packagePath('tesseract.js-core/tesseract-core-lstm.wasm.js')),
    dest: 'tesseract-assets',
  },
  {
    src: normalizePath(packagePath('tesseract.js-core/tesseract-core-lstm.wasm')),
    dest: 'tesseract-assets',
  },
  {
    src: normalizePath(packagePath('tesseract.js-core/tesseract-core-simd-lstm.wasm.js')),
    dest: 'tesseract-assets',
  },
  {
    src: normalizePath(packagePath('tesseract.js-core/tesseract-core-simd-lstm.wasm')),
    dest: 'tesseract-assets',
  },
  {
    src: normalizePath(packagePath('onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.mjs')),
    dest: 'ort-assets',
  },
  {
    src: normalizePath(packagePath('onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm')),
    dest: 'ort-assets',
  },
  ...ocrLanguages.map(language => ({
    src: normalizePath(packagePath(`@tesseract.js-data/${language}/4.0.0_best_int`)),
    dest: `tesseract-assets/${language}`,
  })),
];

export default defineConfig({
  // Relative asset URLs keep the built app working at /<repository>/ on GitHub Pages.
  base: './',
  plugins: [
    viteStaticCopy({
      targets: staticAssets,
    }),
  ],
});
