// Builds single-file versions of the app:  node tools/build.js [artifactOut]
//   dist/prime-growth-360.html   one file, opens offline, easy to share
//   artifactOut (optional)        body-only variant for hosts that add their own <html> wrapper
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

let html = read('index.html');
const css = read('css/styles.css');
html = html.replace('<link rel="stylesheet" href="css/styles.css">', () => '<style>\n' + css + '\n</style>');
html = html.replace(/<script src="(js\/[\w.]+)"><\/script>/g, (_, f) => {
  const code = read(f);
  if (/<\/script/i.test(code)) throw new Error(f + ' contains a closing script tag');
  return '<script>\n' + code + '\n</script>';
});
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/prime-growth-360.html'), html);
console.log('dist/prime-growth-360.html', Math.round(html.length / 1024) + ' KB');

if (process.argv[2]) {
  const head = html.match(/<head>([\s\S]*?)<\/head>/)[1].replace(/<meta charset="utf-8">\s*/, '').replace(/<meta name="viewport"[^>]*>\s*/, '');
  const body = html.match(/<body class="locked">([\s\S]*?)<\/body>/)[1];
  const out = head + '\n<script>document.body.classList.add("locked");</script>\n' + body;
  fs.writeFileSync(process.argv[2], out);
  console.log(process.argv[2], Math.round(out.length / 1024) + ' KB');
}
