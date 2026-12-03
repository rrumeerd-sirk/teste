// Runs the Butterscotch WASM runner inside a dedicated worker.
// Protocol (main -> worker): init, start, key, stop.  (worker -> main): progress, event, log, started, exit, error.

let Module = null;
let audio = null; // { ring: Float32Array, idx: Int32Array, cap: number, heapPtr: number, heapFrames: number, timer, usePostMessage }
let keyDownPtr = 0;
let keyUpPtr = 0;
let running = false;
let opfsMounted = false;
let paused = false;
const keyDownAt = {};

const post = (msg, transfer) => self.postMessage(msg, transfer || []);

// Safari and Firefox leave the message out of e.stack, so always lead with name + message.
function describe(e) {
  if (!e || typeof e !== 'object') return String(e);
  const head = e.name && e.message ? `${e.name}: ${e.message}` : String(e);
  return e.stack && !e.stack.startsWith(head) ? `${head}\n${e.stack}` : (e.stack || head);
}

function onPrint(text) {
  const i = text.indexOf('@@DRWEB ');
  if (i >= 0) {
    const rest = text.slice(i + 8);
    const sp = rest.indexOf(' ');
    post({ type: 'event', name: sp < 0 ? rest : rest.slice(0, sp), data: sp < 0 ? '' : rest.slice(sp + 1) });
    return;
  }
  post({ type: 'log', level: 'info', text });
}

async function opfsDir(path, create = true) {
  let dir;
  try {
    dir = await navigator.storage.getDirectory();
  } catch (e) {
    throw new Error(`This browser won't let the page store the game files (private browsing?). ${describe(e).split('\n')[0]}`);
  }
  for (const part of path.split('/').filter(Boolean)) dir = await dir.getDirectoryHandle(part, { create });
  return dir;
}

async function readText(dir, name) {
  try {
    const fh = await dir.getFileHandle(name);
    return await (await fh.getFile()).text();
  } catch {
    return null;
  }
}

async function writeFile(dir, name, data) {
  const fh = await dir.getFileHandle(name, { create: true });
  if (typeof fh.createWritable === 'function') {
    const w = await fh.createWritable();
    if (data instanceof ReadableStream) await data.pipeTo(w);
    else { await w.write(data); await w.close(); }
    return;
  }
  const h = await syncHandle(fh);
  try {
    await h.truncate(0);
    let at = 0;
    const put = (bytes) => { while (bytes.byteLength) { const n = h.write(bytes, { at }); at += n; bytes = bytes.subarray(n); } };
    if (data instanceof ReadableStream) {
      const reader = data.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        put(value);
      }
    } else {
      put(typeof data === 'string' ? new TextEncoder().encode(data) : new Uint8Array(data));
    }
    await h.flush();
  } finally {
    await h.close();
  }
}

async function syncHandle(fh) {
  for (let i = 0; ; i++) {
    try {
      return await fh.createSyncAccessHandle();
    } catch (e) {
      if (i >= 20 || e.name !== 'NoModificationAllowedError') throw e;
      await new Promise((r) => setTimeout(r, 100));
    }
  }
}

async function syncFiles(bundle, files) {
  const root = await opfsDir(`games/${bundle}`);
  const cacheRaw = await readText(root, '.drweb-cache.json');
  const cache = cacheRaw ? JSON.parse(cacheRaw) : {};
  const todo = files.filter((f) => cache[f.path] !== f.hash);
  const wire = (f) => (f.parts ? f.parts.reduce((a, p) => a + p.size, 0) : f.size);
  const total = todo.reduce((a, f) => a + wire(f), 0);
  let loaded = 0;
  post({ type: 'progress', loaded, total });
  const counter = () => new TransformStream({
    transform(chunk, ctl) {
      loaded += chunk.byteLength;
      post({ type: 'progress', loaded, total });
      ctl.enqueue(chunk);
    },
  });
  const fetchBody = async (url) => {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`download failed: ${url} (${res.status})`);
    return res.body;
  };
  for (const f of todo) {
    const parts = f.path.split('/');
    const name = parts.pop();
    const dir = parts.length ? await opfsDir(`games/${bundle}/${parts.join('/')}`) : root;
    let body;
    if (f.parts) {
      const urls = f.parts.map((p) => p.url);
      let i = 0;
      let reader = null;
      body = new ReadableStream({
        async pull(ctl) {
          for (;;) {
            if (!reader) {
              if (i >= urls.length) { ctl.close(); return; }
              reader = (await fetchBody(urls[i++])).getReader();
            }
            const { done, value } = await reader.read();
            if (done) { reader = null; continue; }
            ctl.enqueue(value);
            return;
          }
        },
      }).pipeThrough(counter());
      if (f.gzip) body = body.pipeThrough(new DecompressionStream('gzip'));
    } else {
      body = (await fetchBody(f.url)).pipeThrough(counter());
    }
    await writeFile(dir, name, body);
    cache[f.path] = f.hash;
    await writeFile(root, '.drweb-cache.json', JSON.stringify(cache));
  }
  post({ type: 'progress', loaded: total, total });
}

function startAudioPump(sab, idxSab, sampleRate, usePostMessage) {
  if (usePostMessage) {
    // Fallback: pull audio frames and send via postMessage
    const heapFrames = 1024;
    const heapPtr = Module._malloc(heapFrames * 2 * 4);
    const target = Math.round(sampleRate * 0.06); // ~60ms buffered
    let framesBuffered = 0;
    
    const pump = () => {
      if (!running || paused) return;
      while (framesBuffered < target) {
        const n = Math.min(heapFrames, target - framesBuffered);
        Module._pullAudioFrames(heapPtr, n);
        const src = new Float32Array(Module.HEAPU8.buffer, heapPtr, n * 2);
        // Copy to a new array for transfer
        const audioData = new Float32Array(src.length);
        audioData.set(src);
        self.postMessage({ type: 'audio', data: audioData }, [audioData.buffer]);
        framesBuffered += n;
      }
    };
    audio = { timer: setInterval(pump, 5), heapPtr, usePostMessage: true };
  } else {
    // SharedArrayBuffer mode (original)
    const ring = new Float32Array(sab);
    const idx = new Int32Array(idxSab);
    const cap = ring.length / 2;
    const heapFrames = 1024;
    const heapPtr = Module._malloc(heapFrames * 2 * 4);
    const target = Math.round(sampleRate * 0.06);
    const pump = () => {
      if (!running || paused) return;
      let w = Atomics.load(idx, 0);
      const r = Atomics.load(idx, 1);
      let want = target - (w - r);
      while (want > 0) {
        const n = Math.min(want, heapFrames);
        Module._pullAudioFrames(heapPtr, n);
        const src = new Float32Array(Module.HEAPU8.buffer, heapPtr, n * 2);
        for (let i = 0; i < n; i++) {
          const o = ((w + i) % cap) * 2;
          ring[o] = src[i * 2];
          ring[o + 1] = src[i * 2 + 1];
        }
        w += n;
        Atomics.store(idx, 0, w);
        want -= n;
      }
    };
    audio = { timer: setInterval(pump, 5), heapPtr, usePostMessage: false };
  }
}

async function start(msg) {
  try {
    await syncFiles(msg.bundle, msg.files);
    const saves = await opfsDir(`saves/${msg.bundle}`);
    await writeFile(saves, 'drweb.ini', msg.ini);

    if (!opfsMounted) {
      if (Module._mountOpfs() !== 0) throw new Error('could not mount OPFS');
      opfsMounted = true;
    }
    keyDownPtr = Module._getKeyDownPtr();
    keyUpPtr = Module._getKeyUpPtr();
    Module._setAudioSampleRate(msg.sampleRate);
    if (msg.playback && msg.playback.length) {
      const n = msg.playback.length / 3;
      const ptr = Module._malloc(msg.playback.length * 4);
      new Int32Array(Module.HEAPU8.buffer, ptr, msg.playback.length).set(msg.playback);
      Module._setPlayback(ptr, n);
    } else {
      Module._setRecording(1);
    }
    running = true;
    Module.ccall('startRunner', null, ['string', 'string'], [
      `/butterscotch/games/${msg.bundle}/${msg.dataPath}`,
      `/butterscotch/saves/${msg.bundle}`,
    ]);
    // Check if we're using postMessage fallback
    const usePostMessage = !msg.audioSab || typeof SharedArrayBuffer === 'undefined';
    if (usePostMessage) {
      startAudioPump(null, null, msg.sampleRate, true);
    } else {
      startAudioPump(msg.audioSab, msg.audioIdx, msg.sampleRate, false);
    }
    post({ type: 'started' });
  } catch (e) {
    post({ type: 'error', message: describe(e) });
  }
}

self.onmessage = async (ev) => {
  const msg = ev.data;
  switch (msg.type) {
    case 'init': {
      try {
        const { default: createButterscotch } = await import(msg.engineUrl);
        const canvasHandle = { id: 'canvas', width: 640, height: 480, transferControlToOffscreen: () => msg.canvas };
        Module = await createButterscotch({
          canvas: canvasHandle,
          print: onPrint,
          printErr: (t) => post({ type: 'log', level: 'error', text: t }),
          locateFile: (p) => new URL(p, msg.engineUrl).href,
        });
        post({ type: 'ready' });
      } catch (e) {
        post({ type: 'error', message: describe(e) });
      }
      break;
    }
    case 'start':
      await start(msg);
      break;
    case 'key': {
      if (!Module || !keyDownPtr) break;
      const now = performance.now();
      if (msg.down) {
        keyDownAt[msg.code] = now;
        Module.HEAPU8[keyDownPtr + msg.code] = 1;
      } else {
        const wait = 40 - (now - (keyDownAt[msg.code] ?? 0));
        const code = msg.code;
        if (wait > 0) setTimeout(() => { Module.HEAPU8[keyUpPtr + code] = 1; }, wait);
        else Module.HEAPU8[keyUpPtr + code] = 1;
      }
      break;
    }
    case 'pause':
      paused = !!msg.paused;
      if (Module && running) Module._setPaused(paused ? 1 : 0);
      break;
    case 'replay': {
      let events = new Int32Array(0);
      if (Module) {
        const n = Module._getRecordCount();
        const ptr = Module._getRecordPtr();
        if (n && ptr) events = new Int32Array(Module.HEAPU8.buffer, ptr, n * 3).slice();
      }
      post({ type: 'replay', id: msg.id, events, frame: Module ? Module._getFrame() : 0 }, [events.buffer]);
      break;
    }
    case 'stop':
      if (Module && running) Module._stopRunner();
      running = false;
      break;
  }
};
