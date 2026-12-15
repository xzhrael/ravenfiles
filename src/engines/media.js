import { FFmpeg } from '@ffmpeg/ffmpeg';
import classWorkerURL from '@ffmpeg/ffmpeg/worker?worker&url';
import coreURL from '@ffmpeg/core?url';
import wasmURL from '@ffmpeg/core/wasm?url';
import { nameWithoutExtension, result } from './common.js';

const audioCodecs = {
  mp3: ['-c:a', 'libmp3lame', '-b:a', '160k'],
  wav: ['-c:a', 'pcm_s16le'],
  m4a: ['-c:a', 'aac', '-b:a', '160k'],
  aac: ['-c:a', 'aac', '-b:a', '160k'],
  flac: ['-c:a', 'flac'],
  ogg: ['-c:a', 'libvorbis', '-q:a', '5'],
};
const videoCodecs = {
  mp4: ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart'],
  mov: ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac'],
  mkv: ['-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', '-c:a', 'aac'],
  webm: ['-c:v', 'libvpx-vp9', '-deadline', 'realtime', '-cpu-used', '6', '-pix_fmt', 'yuv420p', '-c:a', 'libopus'],
  avi: ['-c:v', 'mpeg4', '-q:v', '4', '-pix_fmt', 'yuv420p', '-c:a', 'libmp3lame'],
  gif: ['-an', '-vf', "fps=12,scale='min(640,iw)':-2:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse"],
};
const mime = {
  mp4: 'video/mp4', mov: 'video/quicktime', webm: 'video/webm', mkv: 'video/x-matroska',
  avi: 'video/x-msvideo', gif: 'image/gif', png: 'image/png',
  mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', m4a: 'audio/mp4', flac: 'audio/flac', aac: 'audio/aac',
};
const even = 'pad=ceil(iw/2)*2:ceil(ih/2)*2';

async function useFfmpeg(files, progress, convert) {
  const engine = new FFmpeg();
  let log = '';
  engine.on('log', ({ message }) => { log = `${log}\n${message}`.slice(-2000); });
  engine.on('progress', ({ progress: ratio }) => {
    if (Number.isFinite(ratio) && ratio > 0 && ratio < 1) progress(`Processing media (${Math.round(ratio * 100)}%)…`);
  });
  try {
    progress('Loading the media engine…');
    const loadTimeout = AbortSignal.timeout(90_000);
    try {
      await engine.load({
        classWorkerURL: new URL(classWorkerURL, location.href).href,
        coreURL: new URL(coreURL, location.href).href,
        wasmURL: new URL(wasmURL, location.href).href,
      }, { signal: loadTimeout });
    } catch (error) {
      if (loadTimeout.aborted) throw new Error('The media engine took too long to start. Check your connection and try again.');
      throw error;
    }
    const inputs = [];
    for (const [index, file] of files.entries()) {
      const extension = file.name.match(/\.[a-z0-9]{1,8}$/i)?.[0] || '';
      const input = `input${index}${extension}`;
      await engine.writeFile(input, new Uint8Array(await file.arrayBuffer()));
      inputs.push(input);
    }
    const execute = async (args, output) => {
      progress('Processing media…');
      log = '';
      const status = await engine.exec(['-hide_banner', ...args, output], 180_000);
      if (status !== 0) {
        const reason = log.split('\n').find(line => /matches no streams|does not contain any stream|invalid data|unknown encoder|could not find codec|invalid argument/i.test(line));
        throw new Error(reason?.trim() || 'The media engine could not finish. Check the format or try a shorter file.');
      }
      const data = await engine.readFile(output);
      if (data.length < 16) throw new Error('The output was empty. Check the source and time settings.');
      return data;
    };
    return await convert(inputs, execute, engine);
  } finally {
    engine.terminate();
  }
}

export function pcmForSpeech(file, progress) {
  return useFfmpeg([file], progress, async ([input], execute) => {
    const bytes = await execute(['-i', input, '-vn', '-ac', '1', '-ar', '16000', '-f', 'f32le'], 'speech.raw');
    return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  });
}

export async function runMedia(action, files, options, progress) {
  if (action === 'transcribe') {
    const { transcribe } = await import('./models.js');
    return [await transcribe(files[0], options, progress)];
  }
  return useFfmpeg(files, progress, async (inputs, execute) => {
    const inputArgs = inputs.flatMap(input => ['-i', input]);
    let format = options.format;
    let args = [];
    let filters = [];
    switch (action) {
      case 'video-convert': break;
      case 'audio-convert': args = ['-vn']; break;
      case 'compress-video': format = 'mp4'; args = ['-crf', String(options.crf)]; break;
      case 'trim-video': format = 'mp4'; args = ['-ss', String(options.start), '-t', String(options.duration)]; break;
      case 'mute-video': format = 'mp4'; args = ['-an']; break;
      case 'resize-video': format = 'mp4'; filters = [`scale=-2:${options.height}`]; break;
      case 'rate-video': format = 'mp4'; args = ['-r', String(options.rate)]; break;
      case 'rotate-video': format = 'mp4'; filters = [options.angle === '180' ? 'hflip,vflip' : `transpose=${options.angle === '90' ? 'clock' : 'cclock'}`]; break;
      case 'flip-video': format = 'mp4'; filters = [options.direction === 'Horizontal' ? 'hflip' : 'vflip']; break;
      case 'speed-video': format = 'mp4'; filters = [`setpts=PTS/${options.speed}`]; args = ['-af', `atempo=${options.speed}`]; break;
      case 'frame': format = 'png'; args = ['-ss', String(options.at), '-frames:v', '1', '-update', '1']; break;
      case 'extract-audio': format = 'mp3'; args = ['-vn']; break;
      case 'trim-audio': format = 'mp3'; args = ['-vn', '-ss', String(options.start), '-t', String(options.duration)]; break;
      case 'compress-audio': format = 'mp3'; args = ['-vn']; break;
      case 'normalize-audio': format = 'wav'; args = ['-vn', '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', '-ar', '48000']; break;
      case 'reverse-audio': format = 'wav'; args = ['-vn', '-af', 'areverse']; break;
      case 'speed-audio': format = 'wav'; args = ['-vn', '-af', `atempo=${options.speed}`]; break;
      case 'volume-audio': format = 'wav'; args = ['-vn', '-af', `volume=${options.volume}`]; break;
      case 'rate-audio': format = 'wav'; args = ['-vn', '-ar', String(options.rate)]; break;
      case 'channels-audio': format = 'wav'; args = ['-vn', '-ac', String(options.channels)]; break;
      case 'merge-audio':
        format = 'wav';
        args = ['-filter_complex', `${inputs.map((_, i) => `[${i}:a]aresample=44100,aformat=channel_layouts=stereo[a${i}];`).join('')}${inputs.map((_, i) => `[a${i}]`).join('')}concat=n=${inputs.length}:v=0:a=1[out]`, '-map', '[out]'];
        break;
      default: throw new Error('This media operation is unavailable.');
    }
    if (videoCodecs[format] && format !== 'gif') filters.push(even);
    if (filters.length) args.push('-vf', filters.join(','));
    const codecs = options.bitrate ? ['-c:a', 'libmp3lame', '-b:a', `${options.bitrate}k`] : audioCodecs[format] || videoCodecs[format] || [];
    const data = await execute([...inputArgs, ...args, ...codecs], `output.${format}`);
    const name = action === 'merge-audio' ? 'merged-audio' : `${nameWithoutExtension(files[0].name)}-${action.endsWith('-convert') ? 'converted' : action}`;
    return [result(`${name}.${format}`, data, mime[format])];
  });
}
