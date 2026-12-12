import { defineConfig, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';

// Phaser's source gates optional features behind `typeof FLAG` checks that its own webpack build
// replaces. Do the same so unused renderers/plugins/sound are dropped from the bundle.
const PHASER_FLAGS: Record<string, boolean> = {
  WEBGL_RENDERER: true,
  CANVAS_RENDERER: true,
  WEBGL_DEBUG: false,
  EXPERIMENTAL: false,
  PLUGIN_3D: false,
  PLUGIN_CAMERA3D: false,
  PLUGIN_FBINSTANT: false,
  FEATURE_SOUND: false,
};

function phaserFlags(): Plugin {
  const re = new RegExp(`typeof (${Object.keys(PHASER_FLAGS).join('|')})\\b`, 'g');
  return {
    name: 'phaser-flags',
    enforce: 'pre',
    transform(code, id) {
      if (!id.includes('/phaser/src/') && !id.includes('/phaser/plugins/')) return null;
      if (!re.test(code)) return null;
      re.lastIndex = 0;
      return { code: code.replace(re, (_, flag: string) => (PHASER_FLAGS[flag] ? '"boolean"' : 'undefined')), map: null };
    },
  };
}

export default defineConfig(({ command }) => ({
  base: './',
  server: { host: true },
  plugins: command === 'build' ? [phaserFlags()] : [],
  resolve: {
    alias:
      command === 'build'
        ? [{ find: /^phaser$/, replacement: fileURLToPath(new URL('./src/vendor/phaser-custom.js', import.meta.url)) }]
        : [],
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 1200,
    modulePreload: { polyfill: false },
  },
}));
