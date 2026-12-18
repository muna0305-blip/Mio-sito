const css = require('fs').readFileSync('style.css','utf8');
const s = new Set();
for(const m of css.matchAll(/\.([A-Za-z0-9_-]+)/g)){
  s.add(m[1]);
}
require('fs').writeFileSync('css-classes.txt', [...s].join('\n'));
console.log('done, count:', s.size);