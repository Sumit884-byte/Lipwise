// Microphone capture at 16 kHz. Samples stay in memory for the current take only.
const WORKLET = `
class Capture extends AudioWorkletProcessor {
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) this.port.postMessage(ch.slice(0));
    return true;
  }
}
registerProcessor("lipwise-capture", Capture);
`;

export class Mic {
  private ctx!: AudioContext;
  private chunks: Float32Array[] = [];
  private recording = false;
  level = 0; // latest RMS, for a meter
  readonly sampleRate = 16000;

  async start() {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error("Microphone access needs a secure page (https:// or localhost).");
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
    // Chrome resamples the mic to the context rate, so the model gets 16 kHz directly.
    this.ctx = new AudioContext({ sampleRate: this.sampleRate });
    const url = URL.createObjectURL(new Blob([WORKLET], { type: "text/javascript" }));
    await this.ctx.audioWorklet.addModule(url);
    const node = new AudioWorkletNode(this.ctx, "lipwise-capture");
    node.port.onmessage = (e: MessageEvent<Float32Array>) => {
      const c = e.data;
      let s = 0;
      for (const x of c) s += x * x;
      this.level = Math.sqrt(s / c.length);
      if (this.recording) this.chunks.push(c);
    };
    const mute = this.ctx.createGain();
    mute.gain.value = 0;
    this.ctx.createMediaStreamSource(stream).connect(node).connect(mute).connect(this.ctx.destination);
    await this.ctx.resume();
  }

  begin() {
    this.chunks = [];
    this.recording = true;
  }

  end(): Float32Array {
    this.recording = false;
    const n = this.chunks.reduce((s, c) => s + c.length, 0);
    const out = new Float32Array(n);
    let o = 0;
    for (const c of this.chunks) out.set(c, o), (o += c.length);
    this.chunks = [];
    return out;
  }
}

/** RMS envelope in 10 ms steps: used to find the voice when the speech model can't. */
export function envelope(pcm: Float32Array, rate = 16000): { t: number; rms: number }[] {
  const step = rate / 100;
  const out = [];
  for (let i = 0; i + step <= pcm.length; i += step) {
    let s = 0;
    for (let k = i; k < i + step; k++) s += pcm[k] * pcm[k];
    out.push({ t: (i / rate) * 1000, rms: Math.sqrt(s / step) });
  }
  return out;
}
