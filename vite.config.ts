import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { languages } from './scripts/langPlugin.ts';

// Single-file build so the prototype can be shared as one HTML page.
export default defineConfig({
  plugins: [languages(), viteSingleFile()],
  // Which version of the game a play stat came from (Vercel sets the commit).
  define: { __APP_VERSION__: JSON.stringify(process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? 'dev') },
  build: { outDir: 'dist', assetsInlineLimit: 100000000, chunkSizeWarningLimit: 5000 },
});
