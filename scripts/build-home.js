const { buildSync } = require('esbuild');

buildSync({
  entryPoints: ['assets/css/style.css'],
  minify: true,
  outfile: 'assets/css/site.min.css',
});
buildSync({
  entryPoints: { 'app.min': 'assets/js/app.js' },
  bundle: true,
  splitting: true,
  minify: true,
  format: 'esm',
  target: 'es2020',
  outdir: 'assets/js',
  chunkNames: '[name].min',
});
