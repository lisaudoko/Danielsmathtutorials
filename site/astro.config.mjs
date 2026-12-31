import { readFile } from 'node:fs/promises';
import react from '@astrojs/react';
import { defineConfig } from 'astro/config';

// Lesson content is for logged-in people only, so it is never part of the built
// site. This lets the local preview read it from the private folder. Vite only
// runs configureServer in the preview, so it cannot reach the live website.
const privateLessonPreview = {
  name: 'private-lesson-preview',
  configureServer(server) {
    server.middlewares.use('/__private/lessons', async (request, response) => {
      const match = /^\/([a-z0-9-]+)\/([\da-z]+-\d+)\.json$/.exec((request.url ?? '').split('?')[0]);
      try {
        if (!match) throw new Error('Not a lesson address');
        const file = new URL(`../private/lessons/${match[1]}/${match[2]}.json`, import.meta.url);
        const lesson = await readFile(file, 'utf8');
        response.setHeader('Content-Type', 'application/json; charset=utf-8');
        response.end(lesson);
      } catch {
        response.statusCode = 404;
        response.end();
      }
    });
  },
};

// The same for worksheets, which are kept as scripts so their answers can be tested.
const privateWorksheetPreview = {
  name: 'private-worksheet-preview',
  configureServer(server) {
    server.middlewares.use('/__private/worksheets', async (request, response) => {
      const match = /^\/([a-z0-9-]+)\/(\d+|e)\.json$/.exec((request.url ?? '').split('?')[0]);
      try {
        if (!match) throw new Error('Not a worksheet address');
        const file = new URL(`../private/worksheets/${match[1]}/${match[2]}.mjs`, import.meta.url);
        // The time on the end makes an edited file be read again.
        const { default: sheet } = await import(/* @vite-ignore */ `${file.href}?at=${Date.now()}`);
        response.setHeader('Content-Type', 'application/json; charset=utf-8');
        response.end(JSON.stringify(sheet));
      } catch {
        response.statusCode = 404;
        response.end();
      }
    });
  },
};

// The live host shows ackeeprep/index.html for /ackeeprep/. The preview needs telling.
const ackeePrepPreview = {
  name: 'ackee-prep-preview',
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      if (request.url === '/ackeeprep/' || request.url.startsWith('/ackeeprep/?')) request.url = request.url.replace('/ackeeprep/', '/ackeeprep/index.html');
      next();
    });
  },
};

export default defineConfig({
  output: 'static',
  trailingSlash: 'always',
  devToolbar: { enabled: false },
  server: { host: 'localhost', port: 4321 },
  integrations: [react()],
  vite: { plugins: [privateLessonPreview, privateWorksheetPreview, ackeePrepPreview] },
});
