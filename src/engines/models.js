import { env, pipeline } from '@huggingface/transformers';
import { encodeCanvas, makeCanvas, nameWithoutExtension, textResult } from './common.js';

env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;
const asset = path => new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI).href;
env.backends.onnx.wasm.wasmPaths = {
  mjs: asset('ort-assets/ort-wasm-simd-threaded.asyncify.mjs'),
  wasm: asset('ort-assets/ort-wasm-simd-threaded.asyncify.wasm'),
};

const cache = new Map();
async function model(task, id, progress) {
  if (!cache.has(id)) {
    const loading = pipeline(task, id, {
      device: 'wasm',
      dtype: 'q8',
      progress_callback: event => {
        if (event.status === 'progress') progress(`Downloading model files (${Math.round(event.progress)}%)…`);
      },
    });
    cache.set(id, loading);
    loading.catch(() => cache.delete(id));
  }
  try {
    return await cache.get(id);
  } catch {
    throw new Error('The model could not be loaded. Check your internet connection, then retry.');
  }
}

export async function removeBackground(file, progress) {
  const segment = await model('background-removal', 'Xenova/modnet', progress);
  const url = URL.createObjectURL(file);
  try {
    progress('Separating subject from background…');
    const image = await segment(url);
    const canvas = makeCanvas(image.width, image.height);
    canvas.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(image.data), image.width, image.height), 0, 0);
    return await encodeCanvas(canvas);
  } finally { URL.revokeObjectURL(url); }
}

function timestamp(seconds, format) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const time = [Math.floor(ms / 3_600_000), Math.floor(ms / 60_000) % 60, Math.floor(ms / 1000) % 60];
  return time.map(part => String(part).padStart(2, '0')).join(':')
    + (format === 'srt' ? ',' : '.') + String(ms % 1000).padStart(3, '0');
}

export async function transcribe(file, options, progress) {
  const { pcmForSpeech } = await import('./media.js');
  const audio = await pcmForSpeech(file, progress);
  const speech = await model('automatic-speech-recognition', 'onnx-community/whisper-tiny', progress);
  progress('Transcribing speech…');
  const { format, language } = options;
  const output = await speech(audio, {
    language: language === 'auto' ? undefined : language,
    chunk_length_s: 25,
    stride_length_s: 5,
    return_timestamps: format !== 'txt',
  });
  if (!output.text?.trim()) throw new Error('No speech was found in this recording.');
  const text = format === 'txt' ? output.text.trim() : (format === 'vtt' ? 'WEBVTT\n\n' : '')
    + output.chunks.map(({ text, timestamp: [start, end] }, index) => {
      const from = start ?? 0;
      const to = end ?? audio.length / 16000;
      return `${index + 1}\n${timestamp(from, format)} --> ${timestamp(Math.max(from + .001, to), format)}\n${text.trim()}\n`;
    }).join('\n');
  return textResult(`${nameWithoutExtension(file.name)}.${format}`, text, format === 'vtt' ? 'text/vtt' : 'text/plain;charset=utf-8');
}
