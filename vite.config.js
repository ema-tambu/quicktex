import { defineConfig } from 'vite';
import { icon } from './src/icons.js';

// Inline the SVG icons into index.html so the shell is complete before any JS runs.
const inlineIcons = {
  name: 'inline-icons',
  transformIndexHtml(html) {
    return html.replace(/<span data-icon="([a-z]+)"(?: data-size="(\d+)")?><\/span>/g, (_, name, size) =>
      `<span data-icon="${name}"${size ? ` data-size="${size}"` : ''}>${icon(name, size ? +size : 18)}</span>`);
  },
};

export default defineConfig({
  plugins: [inlineIcons],
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 2500,
  },
});
