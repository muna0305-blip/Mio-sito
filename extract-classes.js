const h = require('fs').readFileSync('index.html','utf8');
const s = new Set();
for(const m of h.matchAll(/class="([^"]*)"/g)){
  m[1].split(/\s+/).forEach(c=>{if(c) s.add(c)});
}
require('fs').writeFileSync('classes.txt', [...s].join('\n'));
console.log('done, count:', s.size);