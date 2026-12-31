// Mengumpulkan suara masuk menjadi potongan 1024 sampel lalu mengirimnya ke halaman.
class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.block = new Float32Array(1024);
    this.fill = 0;
  }

  process([input]) {
    if (!input.length) return true;
    const frames = input[0].length;
    for (let i = 0; i < frames; i++) {
      let v = 0;
      for (const channel of input) v += channel[i];
      this.block[this.fill++] = v / input.length;
      if (this.fill === this.block.length) {
        this.port.postMessage(this.block);
        this.fill = 0;
      }
    }
    return true;
  }
}

registerProcessor('capture', Capture);
