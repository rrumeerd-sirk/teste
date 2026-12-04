import re

# Read the current file
with open('/home/delta/gh/bat/assets/index-0TiSySFt.js', 'r') as f:
    content = f.read()

# Replace dynamic base with hardcoded /teste/
content = re.sub(
    r'var base=document\.currentScript\?document\.currentScript\.src\.replace\(\/\\\/assets\\\/.*\/,\s*\'\'\s*\)\s*:\s*"\/teste";',
    'var base="/teste";',
    content
)

# Fix engine URLs at the top
content = re.sub(
    r'var e=new URL\(base\+\'\/engine\/butterscotch\.mjs\',location\.href\)\.href',
    'var e=new URL("/teste/engine/butterscotch.mjs",location.href).href',
    content
)
content = re.sub(
    r"t=base\+\'/engine/drweb-worker\.js\'",
    't="/teste/engine/drweb-worker.js"',
    content
)
content = re.sub(
    r"n=base\+\'/engine/audio-worklet\.js\'",
    'n="/teste/engine/audio-worklet.js"',
    content
)

# Fix j() function - fetch files.json
content = re.sub(
    r'fetch\(`\/game\/ch\$\{e\}\/files\.json`',
    'fetch(`/teste/game/ch${e}/files.json`)',
    content
)

# Fix M() function - construct URLs for game files
content = re.sub(
    r'url:t\.parts\?t\.parts\[0\]\.url:`\/game\/ch\$\{e\.chapter\}\/\$\{t\.path\}`',
    'url:t.parts?t.parts[0].url:`/teste/game/ch${e.chapter}/${t.path}`',
    content
)

# Fix UI manifest.json fetch
content = re.sub(
    r'fetch\(`\/ui\/manifest\.json`\)',
    'fetch(`/teste/ui/manifest.json`)',
    content
)

# Fix UI sprites loading - using base+'/ui/sprites/'+e+'.png'
content = re.sub(
    r"B\(base\+'/ui/sprites/'\+e\+'\.png'\)",
    'B("/teste/ui/sprites/"+e+".png")',
    content
)

# Fix UI fonts loading
content = re.sub(
    r"B\(base\+'/ui/fonts/'\+e\+'\.png'\)",
    'B("/teste/ui/fonts/"+e+".png")',
    content
)

# Fix UI SFX loading
content = re.sub(
    r"fetch\(base\+'/ui/sfx/'\+t\)",
    'fetch("/teste/ui/sfx/"+t)',
    content
)

# Fix gear-ch2.json fetch
content = re.sub(
    r'fetch\(`\/data\/gear-ch\$\{e\}\.json`\)',
    'fetch(`/teste/data/gear-ch${e}.json`)',
    content
)

# Write the fixed file
with open('/home/delta/gh/bat/assets/index-0TiSySFt.js', 'w') as f:
    f.write(content)

print("Done fixing paths")
