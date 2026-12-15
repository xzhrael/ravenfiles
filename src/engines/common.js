export const nameWithoutExtension = name => name.replace(/\.[^.]+$/, '') || name;
export const result = (name, data, type = 'application/octet-stream') => ({
  name,
  blob: data instanceof Blob ? data : new Blob([data], { type }),
});
export const textResult = (name, text, type = 'text/plain;charset=utf-8') => ({
  ...result(name, text, type),
  text,
});

export function makeCanvas(width, height) {
  if (width < 1 || height < 1 || width > 16000 || height > 16000 || width * height > 40_000_000) {
    throw new Error('Choose smaller dimensions (up to 40 megapixels).');
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

export function encodeCanvas(canvas, format = 'png', quality = .9) {
  const type = `image/${format === 'jpg' ? 'jpeg' : format}`;
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob?.type === type) resolve(blob);
      else reject(new Error(`This browser could not export ${format.toUpperCase()}.`));
    }, type, quality);
  });
}
