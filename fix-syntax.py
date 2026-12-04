import re

# Read the current file
with open('/home/delta/gh/bat/assets/index-0TiSySFt.js', 'r') as f:
    content = f.read()

# Fix the j() function - missing . before {cache:...}
content = content.replace(
    't=fetch(`/teste/game/ch${e}/files.json`),{cache:`no-cache`}).then',
    't=fetch(`/teste/game/ch${e}/files.json`,{cache:`no-cache`}).then'
)

# Also fix the M() function to prepend /teste/ to the URLs from manifest parts
# The current code uses t.parts[0].url which has /game/... but we need /teste/game/...
content = re.sub(
    r'url:t\.parts\?t\.parts\[0\]\.url:`/teste/game/ch\$\{e\.chapter\}\/\$\{t\.path\}`',
    'url:t.parts?t.parts[0].url.replace(/^\\/game/,"/teste/game"):`/teste/game/ch${e.chapter}/${t.path}`',
    content
)

# Write the fixed file
with open('/home/delta/gh/bat/assets/index-0TiSySFt.js', 'w') as f:
    f.write(content)

print("Done fixing syntax")
