import { encodeCanvas, makeCanvas, nameWithoutExtension, result } from './common.js';

export async function runImage(action, file, options, progress) {
  const name = nameWithoutExtension(file.name);
  if (action === 'background') {
    const { removeBackground } = await import('./models.js');
    return [result(`${name}-transparent.png`, await removeBackground(file, progress))];
  }

  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This browser could not open the image. Check its format and try again.');
  });
  try {
    return [await editImage(action, bitmap, name, options)];
  } finally {
    bitmap.close();
  }
}

async function editImage(action, bitmap, name, options) {
  const width = bitmap.width;
  const height = bitmap.height;
  const angle = action === 'rotate-image' ? Number(options.angle) : 0;
  let crop = [0, 0, width, height];
  let output = angle % 180 ? [height, width] : [width, height];

  if (action === 'crop') {
    crop = [options.x, options.y, options.width, options.height];
    if (options.x + options.width > width || options.y + options.height > height) {
      throw new Error(`The crop must fit within the ${width} × ${height} pixel image.`);
    }
    output = crop.slice(2);
  }
  if (action === 'crop-ratio') {
    const [across, down] = options.ratio.split(':').map(Number);
    const croppedWidth = Math.max(1, Math.min(width, Math.round(height * across / down)));
    const croppedHeight = Math.max(1, Math.min(height, Math.round(width * down / across)));
    crop = [Math.floor((width - croppedWidth) / 2), Math.floor((height - croppedHeight) / 2), croppedWidth, croppedHeight];
    output = [croppedWidth, croppedHeight];
  }
  if (action === 'resize') output = [options.width, options.height || Math.max(1, Math.round(height * options.width / width))];

  const format = options.format || 'png';
  const canvas = makeCanvas(...output);
  const context = canvas.getContext('2d', { willReadFrequently: action === 'color-background' || action === 'image-effect' });
  if (format === 'jpg') {
    context.fillStyle = 'white';
    context.fillRect(0, 0, ...output);
  }
  context.save();
  if (angle) {
    context.translate(canvas.width / 2, canvas.height / 2);
    context.rotate(angle * Math.PI / 180);
    context.drawImage(bitmap, -width / 2, -height / 2);
  } else {
    if (action === 'flip-image') {
      const horizontal = options.direction === 'Horizontal';
      context.translate(horizontal ? width : 0, horizontal ? 0 : height);
      context.scale(horizontal ? -1 : 1, horizontal ? 1 : -1);
    }
    const filters = { grayscale: 'grayscale(1)', sepia: 'sepia(1)', invert: 'invert(1)', blur: 'blur(4px)' };
    if (filters[options.effect]) context.filter = filters[options.effect];
    context.drawImage(bitmap, ...crop, 0, 0, ...output);
  }
  context.restore();

  if (action === 'color-background' || ['threshold', 'sharpen'].includes(options.effect)) {
    adjustPixels(context, canvas, action, options);
  }
  if (action === 'watermark-image') {
    if (!options.watermark) throw new Error('Enter a watermark.');
    const size = Math.max(12, output[0] / 20);
    context.font = `bold ${size}px sans-serif`;
    context.lineWidth = Math.max(2, size / 12);
    context.fillStyle = 'white';
    context.strokeStyle = 'rgba(0,0,0,.7)';
    context.strokeText(options.watermark, size / 2, output[1] - size / 2, output[0] - size);
    context.fillText(options.watermark, size / 2, output[1] - size / 2, output[0] - size);
  }
  return result(`${name}-${action === 'image-convert' ? 'converted' : options.effect || action}.${format}`,
    await encodeCanvas(canvas, format, (options.quality || 90) / 100));
}

function adjustPixels(context, canvas, action, options) {
  const { width, height } = canvas;
  const pixels = context.getImageData(0, 0, width, height);
  const data = pixels.data;
  if (action === 'color-background') {
    const hex = options.color.trim().replace(/^#/, '');
    if (hex && !/^[0-9a-f]{6}$/i.test(hex)) throw new Error('Use a six-digit hex color, such as #ffffff.');
    const [red, green, blue] = hex ? hex.match(/.{2}/g).map(value => parseInt(value, 16)) : data;
    for (let i = 0; i < data.length; i += 4) {
      if (Math.hypot(data[i] - red, data[i + 1] - green, data[i + 2] - blue) <= options.tolerance) data[i + 3] = 0;
    }
  } else if (options.effect === 'threshold') {
    for (let i = 0; i < data.length; i += 4) {
      data[i] = data[i + 1] = data[i + 2] = data[i] * .2126 + data[i + 1] * .7152 + data[i + 2] * .0722 >= 128 ? 255 : 0;
    }
  } else {
    const source = new Uint8ClampedArray(data);
    const row = width * 4;
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const start = y * row + x * 4;
        for (let i = start; i < start + 3; i++) {
          data[i] = 5 * source[i] - source[i - row] - source[i + row] - source[i - 4] - source[i + 4];
        }
      }
    }
  }
  context.putImageData(pixels, 0, 0);
}
