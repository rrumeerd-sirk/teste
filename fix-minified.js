const fs = require('fs');

let code = fs.readFileSync('/home/delta/gh/bat/assets/index-0TiSySFt.js', 'utf8');

// Fix the malformed URL - the issue is `new URL(/teste` which is parsed as regex
// Should be `new URL(\`/teste/engine/butterscotch.mjs\`, ...)`
code = code.replace(
    'var e=new URL(/teste`/engine/butterscotch.mjs`,location.href).href',
    'var e=new URL(`/teste/engine/butterscotch.mjs`,location.href).href'
);

// Also fix the worker URL and worklet URL
code = code.replace(
    't=`/teste/engine/drweb-worker.js`',
    't=`/teste/engine/drweb-worker.js`'
);
code = code.replace(
    'n=`/teste/engine/audio-worklet.js`',
    'n=`/teste/engine/audio-worklet.js`'
);

// The issue is the base path is hardcoded. Let's make it dynamic based on script location
// Replace the hardcoded /teste with dynamic base path detection
const dynamicBase = `
var base=document.currentScript?document.currentScript.src.replace(/\\/assets\\/.*/,''):'/teste';
var e=new URL(base+'/engine/butterscotch.mjs',location.href).href;
var t=base+'/engine/drweb-worker.js';
var n=base+'/engine/audio-worklet.js';
`;

// Find and replace the first few lines that define e, t, n
const oldStart = 'var e=new URL(`/teste/engine/butterscotch.mjs`,location.href).href,t=`/teste/engine/drweb-worker.js`,n=`/teste/engine/audio-worklet.js`';
if (code.includes(oldStart)) {
    code = code.replace(oldStart, dynamicBase);
} else {
    // Try alternative pattern
    const altStart = 'var e=new URL(/teste`/engine/butterscotch.mjs`,location.href).href,t=`/teste/engine/drweb-worker.js`,n=`/teste/engine/audio-worklet.js`';
    if (code.includes(altStart)) {
        code = code.replace(altStart, dynamicBase);
    } else {
        console.log('Could not find URL patterns to replace');
    }
}

fs.writeFileSync('/home/delta/gh/bat/assets/index-0TiSySFt.js', code);
console.log('Fixed minified JS');
