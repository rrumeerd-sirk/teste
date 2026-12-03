const fs = require('fs');

// Read the minified JS
let code = fs.readFileSync('/home/delta/gh/bat/assets/index-0TiSySFt.js', 'utf8');

// First, let me restore the original and redo the patch properly
// Let's find the original pattern from the backup or reconstruct it
// Since we patched it already, let's just fix the syntax issue

// The problem is: `}}) this.node.port.onmessage=` - missing semicolon
// Fix it:
code = code.replace(
    '}}) this.node.port.onmessage=e=>{',
    '}});this.node.port.onmessage=e=>{'
);

fs.writeFileSync('/home/delta/gh/bat/assets/index-0TiSySFt.js', code);
console.log('Fixed syntax error');
