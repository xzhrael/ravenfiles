export const categories = [
  { id: 'pdf', label: 'PDF & Documents', icon: 'document', color: 'rose', detail: 'Edit, organize and scan' },
  { id: 'image', label: 'Images', icon: 'image', color: 'violet', detail: 'Resize, convert and retouch' },
  { id: 'video', label: 'Video', icon: 'video', color: 'blue', detail: 'Trim, compress and extract' },
  { id: 'audio', label: 'Audio', icon: 'audio', color: 'mint', detail: 'Convert, edit and transcribe' },
  { id: 'other', label: 'Other files', icon: 'archive', color: 'amber', detail: 'Archives, data and checksums' },
];

const number = (key, label, value, min = 1, max = 16000, step = 1) => ({ key, label, value, min, max, step, type: 'number' });
const text = (key, label, value = '') => ({ key, label, value, type: 'text' });
const select = (key, label, options) => ({ key, label, value: options[0], options, type: 'select' });
const tool = (id, category, name, description, icon, options = {}) => ({
  id, category, name, description, icon, action: id, fields: [], ...options,
});
const images = '.jpg,.jpeg,.png,.webp,.avif,.gif,.bmp,.ico';
const video = '.mp4,.mov,.avi,.mkv,.webm,.mpeg,.mpg,.m4v,.3gp,.ts,.wmv,.flv';
const audio = '.mp3,.wav,.m4a,.flac,.ogg,.opus,.aac,.wma,.aiff,.amr';
const range = text('pages', 'Pages in output order (e.g. 3,1,4-6)', '1');
const quality = number('quality', 'Quality (%)', 74, 1, 100);
const trim = [number('start', 'Start (seconds)', 0, 0, 86400, .1), number('duration', 'Duration (seconds)', 10, .1, 86400, .1)];
const mediaFormat = (values) => select('format', 'Output format', values);

const pdfTools = [
  tool('compress-pdf', 'pdf', 'Compress PDF', 'Reduce file size with adjustable page quality.', 'compress', { fields: [number('dpi', 'Resolution (DPI)', 110, 36, 240), quality] }),
  tool('merge-pdf', 'pdf', 'Merge PDF', 'Combine multiple PDFs in the order you choose.', 'merge', { multiple: true }),
  tool('organize-pdf', 'pdf', 'Organize PDF', 'Reorder, duplicate or remove pages.', 'layers', { fields: [range] }),
  tool('split-pdf', 'pdf', 'Split PDF', 'Save every page as its own PDF in a ZIP file.', 'split'),
  tool('extract-pdf', 'pdf', 'Extract PDF pages', 'Save a specific page or page range as a PDF.', 'split', { fields: [range] }),
  tool('rotate-pdf', 'pdf', 'Rotate PDF', 'Rotate every page without changing page content.', 'rotate', { fields: [select('angle', 'Rotation', ['90', '180', '270'])] }),
  tool('sign-pdf', 'pdf', 'Sign PDF', 'Place a typed visual signature on a page.', 'pen', { fields: [text('signature', 'Signature'), number('page', 'Page', 1), number('x', 'From left (%)', 10, 0, 90), number('y', 'From bottom (%)', 10, 0, 90)] }),
  tool('fill-pdf', 'pdf', 'Fill PDF form', 'Fill named text fields in an interactive PDF form.', 'pen', { fields: [text('values', 'Text fields as JSON (e.g. {"Name":"Ada"})')] }),
  tool('flatten-pdf', 'pdf', 'Flatten PDF form', 'Turn interactive form fields into page content.', 'layers'),
  tool('number-pdf', 'pdf', 'Number PDF pages', 'Add page numbers centered in the bottom margin.', 'document'),
  tool('watermark-pdf', 'pdf', 'Watermark PDF', 'Stamp a text watermark across each page.', 'pen', { fields: [text('watermark', 'Watermark', 'DRAFT')] }),
  tool('metadata-pdf', 'pdf', 'Remove PDF metadata', 'Clear common author, title and subject fields.', 'document'),
  tool('pdf-text', 'pdf', 'PDF to text', 'Extract selectable text from PDF pages.', 'text'),
  tool('ocr', 'pdf', 'OCR to Text', 'Extract text from scans, images and PDFs.', 'scan', { accept: `.pdf,${images}`, fields: [select('language', 'Document language', ['English', 'Indonesian', 'Spanish', 'French', 'German'])] }),
  tool('scan', 'pdf', 'Scan document', 'Capture a page with your camera or create a PDF from photos.', 'scan', { accept: images, multiple: true, camera: true }),
  tool('images-pdf', 'pdf', 'Images to PDF', 'Combine photos into a single PDF, one image per page.', 'image', { accept: images, multiple: true }),
  tool('text-pdf', 'pdf', 'Text to PDF', 'Make a paginated PDF from a plain text document.', 'document', { accept: '.txt,.md,.log' }),
  ...['png', 'jpg', 'webp'].map(format => tool(`pdf-${format}`, 'pdf', `PDF to ${format.toUpperCase()}`, `Export PDF pages as ${format.toUpperCase()} images.`, 'image', { action: 'pdf-images', preset: { format }, fields: [number('dpi', 'Resolution (DPI)', 120, 36, 240)] })),
].map(item => ({ accept: '.pdf', ...item }));

const imageTools = [
  tool('background', 'image', 'Remove Background', 'Separate the subject and export a transparent PNG.', 'cutout'),
  tool('resize', 'image', 'Resize Image', 'Change width and height or keep the original proportions.', 'resize', { fields: [number('width', 'Width (pixels)', 1200), number('height', 'Height (pixels, 0 = proportional)', 0, 0)] }),
  tool('crop', 'image', 'Crop image', 'Keep a precise rectangle using pixel coordinates.', 'crop', { fields: [number('x', 'Left (pixels)', 0, 0), number('y', 'Top (pixels)', 0, 0), number('width', 'Width (pixels)', 300), number('height', 'Height (pixels)', 300)] }),
  tool('compress-image', 'image', 'Compress image', 'Export a lighter JPEG or WebP with adjustable quality.', 'compress', { fields: [mediaFormat(['webp', 'jpg']), quality] }),
  tool('rotate-image', 'image', 'Rotate image', 'Turn an image by 90, 180 or 270 degrees.', 'rotate', { fields: [select('angle', 'Rotation', ['90', '180', '270'])] }),
  tool('flip-image', 'image', 'Flip image', 'Mirror an image horizontally or vertically.', 'flip', { fields: [select('direction', 'Direction', ['Horizontal', 'Vertical'])] }),
  tool('strip-image', 'image', 'Remove image metadata', 'Re-encode pixels as PNG without embedded metadata.', 'image'),
  tool('watermark-image', 'image', 'Watermark image', 'Add a text watermark in the bottom left corner.', 'pen', { fields: [text('watermark', 'Watermark', 'DRAFT')] }),
  tool('color-background', 'image', 'Remove solid background', 'Make pixels matching a sampled color transparent.', 'cutout', { fields: [text('color', 'Hex color (blank samples top-left)'), number('tolerance', 'Tolerance', 35, 0, 255)] }),
  ...['grayscale', 'sepia', 'invert', 'sharpen', 'blur', 'threshold'].map(effect => tool(`image-${effect}`, 'image', `${effect[0].toUpperCase()}${effect.slice(1)} image`, `Apply a ${effect} filter and save the result as PNG.`, 'image', { action: 'image-effect', preset: { effect } })),
  ...[128, 256, 512, 720, 1080, 1920, 2048, 3840].map(width => tool(`resize-${width}`, 'image', `Resize image to ${width}px`, `Set width to ${width} pixels and preserve the aspect ratio.`, 'resize', { action: 'resize', preset: { width, height: 0 } })),
  ...['1:1', '4:3', '3:2', '16:9', '9:16', '4:5', '2:1', '21:9'].map(ratio => tool(`crop-${ratio.replace(':', 'x')}`, 'image', `Crop image to ${ratio}`, `Center-crop an image to a ${ratio} aspect ratio.`, 'crop', { action: 'crop-ratio', preset: { ratio } })),
].map(item => ({ accept: images, ...item }));

const videoTools = [
  tool('compress-video', 'video', 'Compress video', 'Re-encode to MP4 with adjustable visual quality.', 'compress', { fields: [number('crf', 'Compression (higher = smaller)', 28, 16, 42)] }),
  tool('trim-video', 'video', 'Trim video', 'Save a clip from a start time and duration.', 'crop', { fields: trim }),
  tool('extract-audio', 'video', 'Extract audio', 'Save the audio track from a video as MP3.', 'audio'),
  tool('frame', 'video', 'Extract video frame', 'Save a frame from a specified timestamp as PNG.', 'image', { fields: [number('at', 'Time (seconds)', 0, 0, 86400, .1)] }),
  tool('mute-video', 'video', 'Mute video', 'Create an MP4 with no audio track.', 'audio'),
  tool('rotate-video', 'video', 'Rotate video', 'Turn a clip clockwise or counterclockwise.', 'rotate', { fields: [select('angle', 'Rotation', ['90', '180', '270'])] }),
  tool('flip-video', 'video', 'Flip video', 'Mirror video horizontally or vertically.', 'flip', { fields: [select('direction', 'Direction', ['Horizontal', 'Vertical'])] }),
  tool('speed-video', 'video', 'Change video speed', 'Adjust playback speed for video and any audio track.', 'video', { fields: [number('speed', 'Speed multiplier', 1.5, .5, 2, .1)] }),
  tool('subtitles', 'video', 'Video to Subtitles', 'Transcribe speech and export SRT or WebVTT captions.', 'text', { action: 'transcribe', preset: { video: true }, fields: [select('language', 'Speech language', ['auto', 'english', 'indonesian', 'spanish', 'french', 'german']), mediaFormat(['srt', 'vtt'])] }),
  ...[240, 360, 480, 540, 720, 1080, 1440, 2160].map(height => tool(`video-${height}p`, 'video', `Resize video to ${height}p`, `Set video height to ${height} pixels and preserve proportions.`, 'resize', { action: 'resize-video', preset: { height } })),
  ...[15, 24, 25, 30, 50, 60].map(rate => tool(`video-${rate}fps`, 'video', `Convert video to ${rate} FPS`, `Re-encode a video at ${rate} frames per second.`, 'video', { action: 'rate-video', preset: { rate } })),
].map(item => ({ accept: video, ...item }));

const audioTools = [
  tool('transcribe', 'audio', 'Transcribe Audio', 'Turn recorded speech into text or timed captions.', 'wave', { fields: [select('language', 'Speech language', ['auto', 'english', 'indonesian', 'spanish', 'french', 'german']), mediaFormat(['txt', 'srt', 'vtt'])] }),
  tool('trim-audio', 'audio', 'Trim audio', 'Keep a segment of an audio recording.', 'crop', { fields: trim }),
  tool('merge-audio', 'audio', 'Merge audio', 'Join audio tracks in the order you choose.', 'merge', { multiple: true }),
  tool('compress-audio', 'audio', 'Compress audio', 'Choose an MP3 bitrate to reduce file size.', 'compress', { fields: [select('bitrate', 'Bitrate (kbps)', ['96', '64', '128', '160', '192', '256'])] }),
  tool('normalize-audio', 'audio', 'Normalize audio', 'Adjust loudness to a consistent listening level.', 'wave'),
  tool('reverse-audio', 'audio', 'Reverse audio', 'Play audio samples in reverse order.', 'rotate'),
  tool('speed-audio', 'audio', 'Change audio speed', 'Change playback speed without shifting pitch.', 'audio', { fields: [number('speed', 'Speed multiplier', 1.5, .5, 2, .1)] }),
  tool('volume-audio', 'audio', 'Change audio volume', 'Boost or reduce the level of a recording.', 'audio', { fields: [number('volume', 'Volume multiplier', 1.5, .1, 5, .1)] }),
  ...[8000, 16000, 22050, 24000, 32000, 44100, 48000, 96000].map(rate => tool(`audio-${rate}hz`, 'audio', `Resample audio to ${rate.toLocaleString('en-US')} Hz`, `Save WAV audio at ${rate.toLocaleString('en-US')} samples per second.`, 'wave', { action: 'rate-audio', preset: { rate } })),
  ...[1, 2].map(channels => tool(`audio-${channels}ch`, 'audio', `Convert audio to ${channels === 1 ? 'mono' : 'stereo'}`, `Save a ${channels === 1 ? 'single-channel' : 'two-channel'} WAV file.`, 'audio', { action: 'channels-audio', preset: { channels } })),
].map(item => ({ accept: audio, ...item }));

const otherTools = [
  tool('zip', 'other', 'Create ZIP', 'Bundle multiple files into a downloadable ZIP archive.', 'archive', { multiple: true }),
  tool('unzip', 'other', 'Extract ZIP', 'List archive contents and download extracted files.', 'archive', { accept: '.zip' }),
  tool('gzip', 'other', 'Compress to GZIP', 'Compress a single file into a .gz archive.', 'compress'),
  tool('gunzip', 'other', 'Extract GZIP', 'Restore the original bytes from a .gz archive.', 'archive', { accept: '.gz,.gzip' }),
  tool('csv-json', 'other', 'CSV to JSON', 'Turn header-based CSV rows into a JSON array.', 'data', { accept: '.csv,.tsv' }),
  tool('json-csv', 'other', 'JSON to CSV', 'Flatten a JSON array of rows into a CSV file.', 'data', { accept: '.json' }),
  tool('json-pretty', 'other', 'Format JSON', 'Indent JSON for readability.', 'data', { accept: '.json,.txt' }),
  tool('json-min', 'other', 'Minify JSON', 'Remove whitespace from valid JSON.', 'compress', { accept: '.json,.txt' }),
  tool('base64', 'other', 'Encode Base64', 'Encode the bytes of any file as Base64 text.', 'text'),
  tool('unbase64', 'other', 'Decode Base64', 'Restore binary bytes from Base64 text.', 'text', { accept: '.txt,.b64,.base64', fields: [text('filename', 'Output filename', 'decoded.bin')] }),
  ...['SHA-1', 'SHA-256', 'SHA-384', 'SHA-512'].map(algorithm => tool(`checksum-${algorithm.toLowerCase()}`, 'other', `${algorithm} checksum`, `Generate a ${algorithm} fingerprint for a file.`, 'data', { action: 'checksum', preset: { algorithm } })),
];

function pairs(category, inputs, outputs) {
  return inputs.flatMap(source => outputs.filter(format => source !== format).map(format => {
    const name = `${source.toUpperCase()} to ${format.toUpperCase()}`;
    return tool(`${category}-${source}-${format}`, category, name, `Convert ${source.toUpperCase()} files to ${format.toUpperCase()}.`, 'convert', {
      action: `${category}-convert`,
      accept: source === 'jpg' ? '.jpg,.jpeg' : source === 'aiff' ? '.aiff,.aif' : `.${source}`,
      preset: { format },
    });
  }));
}

export const tools = [
  ...pdfTools, ...imageTools, ...videoTools, ...audioTools, ...otherTools,
  ...pairs('image', ['jpg', 'png', 'webp', 'gif', 'bmp', 'avif', 'ico'], ['jpg', 'png', 'webp']),
  ...pairs('video', ['mp4', 'mov', 'avi', 'mkv', 'webm', 'mpeg', 'm4v', '3gp', 'ts', 'wmv', 'flv'], ['mp4', 'webm', 'mkv', 'mov', 'avi', 'gif']),
  ...pairs('audio', ['mp3', 'wav', 'm4a', 'flac', 'ogg', 'aac', 'opus', 'wma', 'aiff', 'amr'], ['mp3', 'wav', 'm4a', 'flac', 'ogg', 'aac']),
];

export const featured = ['compress-pdf', 'background', 'video-mov-mp4', 'transcribe'];
export const quick = ['merge-pdf', 'resize', 'ocr'];
