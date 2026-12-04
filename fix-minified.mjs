import fs from 'fs';

let code = fs.readFileSync('/home/delta/gh/bat/assets/index-0TiSySFt.js', 'utf8');

// The issue is the malformed URL - the minified code has `/teste` without quotes
// Fix the URL construction to be dynamic based on script location
const dynamicBase = `
var base=document.currentScript?document.currentScript.src.replace(/\\/assets\\/.*/,''):'/teste';
var e=new URL(base+'/engine/butterscotch.mjs',location.href).href;
var t=base+'/engine/drweb-worker.js';
var n=base+'/engine/audio-worklet.js';
`;

// Try to find the original pattern
const patterns = [
    'var e=new URL(`/teste/engine/butterscotch.mjs`,location.href).href,t=`/teste/engine/drweb-worker.js`,n=`/teste/engine/audio-worklet.js`',
    'var e=new URL(/teste`/engine/butterscotch.mjs`,location.href).href,t=`/teste/engine/drweb-worker.js`,n=`/teste/engine/audio-worklet.js`',
    'var e=new URL(`/engine/butterscotch.mjs`,location.href).href,t=`/engine/drweb-worker.js`,n=`/engine/audio-worklet.js`'
];

let replaced = false;
for (const pattern of patterns) {
    if (code.includes(pattern)) {
        code = code.replace(pattern, dynamicBase);
        replaced = true;
        console.log('Replaced pattern:', pattern.substring(0, 50));
        break;
    }
}

if (!replaced) {
    console.log('Could not find URL patterns to replace');
    console.log('First 200 chars:', code.substring(0, 200));
}

fs.writeFileSync('/home/delta/gh/bat/assets/index-0TiSySFt.js', code);
console.log('Fixed minified JS');
