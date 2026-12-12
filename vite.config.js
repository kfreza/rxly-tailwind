import { defineConfig } from 'vite';
import tailwindcss from '@tailwindcss/vite';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));

// Expands <!-- @include path --> (relative to src/) in index.html.
function htmlInclude() {
  const pattern = /<!--\s*@include\s+([\w./-]+)\s*-->/g;
  const expand = (html, depth = 0) =>
    depth > 5
      ? html
      : html.replace(pattern, (_, file) =>
          expand(readFileSync(resolve(root, 'src', file), 'utf8'), depth + 1),
        );

  return {
    name: 'html-include',
    transformIndexHtml: { order: 'pre', handler: (html) => expand(html) },
    handleHotUpdate({ file, server }) {
      if (file.endsWith('.html')) server.ws.send({ type: 'full-reload' });
    },
  };
}

// Preloads the Latin body font so text doesn't swap late on first paint.
function preloadFont() {
  return {
    name: 'preload-font',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        const find = (re) => Object.keys(bundle || {}).find((f) => re.test(f));
        const latin = find(/plus-jakarta-sans-latin-wght-normal-[\w-]+\.woff2$/);
        const bangla = find(/noto-sans-bengali-bengali-wght-normal-[\w-]+\.woff2$/);
        const tags = [];
        if (latin) {
          tags.push({
            tag: 'link',
            attrs: { rel: 'preload', as: 'font', type: 'font/woff2', href: `/${latin}`, crossorigin: '' },
            injectTo: 'head',
          });
        }
        // Returning Bangla visitors only: fetch the Bengali font early to cut the late reflow.
        if (bangla) {
          tags.push({
            tag: 'script',
            children: `try{if(localStorage.getItem('rxly-lang')==='bn'){var l=document.createElement('link');l.rel='preload';l.as='font';l.type='font/woff2';l.crossOrigin='';l.href='/${bangla}';document.head.appendChild(l)}}catch(e){}`,
            injectTo: 'head',
          });
        }
        return tags;
      },
    },
  };
}

export default defineConfig({
  plugins: [htmlInclude(), tailwindcss(), preloadFont()],
});
