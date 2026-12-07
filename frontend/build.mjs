import { transformAsync } from '@babel/core';
import angularLinker from '@angular/compiler-cli/linker/babel';
import { readFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { copyFile, mkdir, rm } from 'node:fs/promises';
await rm('dist', { force: true, recursive: true });
await mkdir('dist');
await build({
  entryPoints: ['.build/main.js'], outfile: 'dist/app.js', bundle: true,
  plugins: [{
    name: 'angular-linker',
    setup(builder) {
      builder.onLoad({ filter: /[@]angular\/.*\.mjs$/ }, async ({ path }) => {
        const source = await readFile(path, 'utf8');
        if (!source.includes('ɵɵngDeclare')) return;
        const result = await transformAsync(source, {
          filename: path, plugins: [angularLinker], babelrc: false, configFile: false
        });
        return { contents: result.code, loader: 'js' };
      });
    }
  }],
  minify: true, format: 'esm', define: { ngDevMode: 'false' }
});
await Promise.all(['index.html', 'style.css', 'mark.svg'].map(file => copyFile('src/' + file, 'dist/' + file)));
