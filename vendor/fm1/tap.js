// The FM-1's output, passed through and, while asked, copied to the page in
// blocks: what is heard is what is recorded, every knob turned included.
class Fm1Tap extends AudioWorkletProcessor {
  constructor() {
    super();
    this.on = false;
    this.l = [];
    this.r = [];
    this.n = 0;
    this.port.onmessage = (e) => {
      if (e.data === "start") { this.on = true; this.l = []; this.r = []; this.n = 0; }
      else if (e.data === "stop") { this.flush(); this.on = false; this.port.postMessage({ done: true }); }
    };
  }
  flush() {
    if (!this.n) return;
    const l = new Float32Array(this.n), r = new Float32Array(this.n);
    let at = 0;
    for (let i = 0; i < this.l.length; i++) { l.set(this.l[i], at); r.set(this.r[i], at); at += this.l[i].length; }
    this.port.postMessage({ l, r }, [l.buffer, r.buffer]);
    this.l = []; this.r = []; this.n = 0;
  }
  process(inputs, outputs) {
    const input = inputs[0], output = outputs[0];
    for (let c = 0; c < output.length; c++) output[c].set(input[c] ?? input[0] ?? output[c].fill(0));
    if (this.on && input.length) {
      this.l.push(input[0].slice());
      this.r.push((input[1] ?? input[0]).slice());
      this.n += input[0].length;
      if (this.n >= 8192) this.flush();
    }
    return true;
  }
}
registerProcessor("fm1-tap", Fm1Tap);
