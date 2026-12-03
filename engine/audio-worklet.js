// Plays interleaved stereo float frames produced by the runner worker.
// Supports both SharedArrayBuffer (cross-origin isolated) and postMessage fallback modes.
class DrwebRingPlayer extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const { ring, idx, usePostMessage } = options.processorOptions;
    
    this.usePostMessage = usePostMessage;
    this.volume = 1;
    this.buffer = new Float32Array(0);
    this.bufferOffset = 0;
    
    if (usePostMessage) {
      // Fallback mode: receive audio chunks via port.onmessage
      this.port.onmessage = (e) => {
        if (e.data.type === 'audio') {
          this._appendBuffer(new Float32Array(e.data.data));
        } else if (typeof e.data.volume === 'number') {
          this.volume = e.data.volume;
        }
      };
    } else {
      // SharedArrayBuffer mode (original)
      this.ring = new Float32Array(ring);
      this.idx = new Int32Array(idx);
      this.cap = this.ring.length / 2;
      this.port.onmessage = (e) => { if (typeof e.data.volume === 'number') this.volume = e.data.volume; };
    }
  }

  _appendBuffer(chunk) {
    // Simple ring buffer using JS arrays
    const newLength = this.buffer.length - this.bufferOffset + chunk.length;
    if (newLength > this.buffer.length * 1.5) {
      // Compact buffer occasionally
      this.buffer = this.buffer.slice(this.bufferOffset);
      this.bufferOffset = 0;
    }
    const newBuffer = new Float32Array(this.bufferOffset + chunk.length);
    newBuffer.set(this.buffer.subarray(this.bufferOffset));
    newBuffer.set(chunk, this.buffer.length - this.bufferOffset);
    this.buffer = newBuffer;
  }

  process(_inputs, outputs) {
    const out = outputs[0];
    const L = out[0];
    const R = out[1] || out[0];
    const n = L.length;
    const v = this.volume;

    if (this.usePostMessage) {
      // PostMessage fallback mode
      let available = this.buffer.length - this.bufferOffset;
      if (available < n) {
        // Not enough data - output silence
        for (let i = 0; i < n; i++) {
          L[i] = 0;
          R[i] = 0;
        }
        return true;
      }
      for (let i = 0; i < n; i++) {
        const o = (this.bufferOffset + i) * 2;
        L[i] = this.buffer[o] * v;
        R[i] = this.buffer[o + 1] * v;
      }
      this.bufferOffset += n;
      // Cleanup old data periodically
      if (this.bufferOffset > 4096) {
        this.buffer = this.buffer.slice(this.bufferOffset * 2);
        this.bufferOffset = 0;
      }
    } else {
      // SharedArrayBuffer mode (original)
      const w = Atomics.load(this.idx, 0);
      let r = Atomics.load(this.idx, 1);
      const avail = w - r;
      if (avail > this.cap / 2) r = w - n;
      for (let i = 0; i < n; i++) {
        if (r < w) {
          const o = (r % this.cap) * 2;
          L[i] = this.ring[o] * v;
          R[i] = this.ring[o + 1] * v;
          r++;
        } else {
          L[i] = 0;
          R[i] = 0;
        }
      }
      Atomics.store(this.idx, 1, r);
    }
    return true;
  }
}

registerProcessor('drweb-ring-player', DrwebRingPlayer);
