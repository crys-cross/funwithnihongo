import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  build: {
    // Japanese fonts come in hundreds of small files. Embedded in the CSS, every visitor would download them all.
    assetsInlineLimit: 0,
    // three.js is most of the main file and is needed on the first screen, so splitting it wouldn't help.
    chunkSizeWarningLimit: 1300,
  },
});
