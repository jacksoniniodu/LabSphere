import { build } from 'esbuild';
import { copyFile, mkdir, rm } from 'node:fs/promises';
await rm('dist', { force: true, recursive: true });
await mkdir('dist');
await build({
  entryPoints: ['.build/main.js'], outfile: 'dist/app.js', bundle: true,
  minify: true, format: 'esm', define: { ngDevMode: 'false' }
});
await Promise.all(['index.html', 'style.css', 'mark.svg'].map(file => copyFile('src/' + file, 'dist/' + file)));
