import { encodeCanvas, makeCanvas } from './engines/common.js';
import { icon } from './icons.js';

function paint(context, stroke, from, to) {
  context.globalCompositeOperation = stroke.mode === 'erase' ? 'destination-out' : 'source-over';
  context.beginPath();
  if (from.x === to.x && from.y === to.y) {
    context.arc(to.x, to.y, stroke.radius, 0, 2 * Math.PI);
    context.fill();
  } else {
    context.lineWidth = stroke.radius * 2;
    context.lineCap = 'round';
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
  }
  context.globalCompositeOperation = 'source-over';
}

function replay(context, mask, strokes, width, height) {
  context.clearRect(0, 0, width, height);
  context.drawImage(mask, 0, 0, width, height);
  for (const stroke of strokes) {
    let previous = stroke.points[0];
    for (const point of stroke.points) {
      paint(context, stroke, previous, point);
      previous = point;
    }
  }
}

function composite(context, original, mask, compare = false) {
  const { width, height } = context.canvas;
  context.clearRect(0, 0, width, height);
  context.drawImage(original, 0, 0, width, height);
  if (!compare) {
    context.globalCompositeOperation = 'destination-in';
    context.drawImage(mask, 0, 0, width, height);
    context.globalCompositeOperation = 'source-over';
  }
}

export async function openMaskEditor(container, file, result) {
  const original = await createImageBitmap(file);
  let cutout;
  try {
    cutout = await createImageBitmap(result.blob);
    return setupEditor(container, original, cutout, result.name);
  } catch (error) {
    original.close();
    cutout?.close();
    throw error;
  }
}

function setupEditor(container, original, cutout, filename) {
  const scale = Math.min(1, 900 / original.width, 430 / original.height);
  const width = Math.max(1, Math.round(original.width * scale));
  const height = Math.max(1, Math.round(original.height * scale));
  const mask = makeCanvas(width, height);
  const maskContext = mask.getContext('2d');
  const maxBrush = Math.max(1, Math.min(200, width, height));
  const startSize = Math.min(maxBrush, Math.max(8, Math.round(maxBrush * .18)));

  container.innerHTML = `
    <section class="mask-editor" aria-labelledby="mask-title">
      <h3 id="mask-title" tabindex="-1">Refine cutout</h3>
      <p id="brush-instructions">Brush over the image to erase or restore. With the canvas focused, use arrow keys to move and Space to paint.</p>
      <div class="mask-toolbar">
        <div class="brush-modes" role="group" aria-label="Brush mode">
          <button type="button" class="secondary" data-brush-mode="erase" aria-pressed="true">Erase</button>
          <button type="button" class="secondary" data-brush-mode="restore" aria-pressed="false">Restore</button>
        </div>
        <div class="mask-history" role="group" aria-label="Edit controls">
          <button type="button" class="secondary" data-mask-undo disabled>Undo</button>
          <button type="button" class="secondary" data-mask-compare aria-pressed="false">Show original</button>
        </div>
      </div>
      <div class="brush-size">
        <label for="brush-size">Brush size</label>
        <input id="brush-size" type="range" min="1" max="${maxBrush}" value="${startSize}">
        <output for="brush-size" aria-hidden="true">${startSize} px</output>
      </div>
      <div class="brush-board" style="--board-width: ${width}px">
        <canvas width="${width}" height="${height}" tabindex="0" aria-label="Cutout brush canvas" aria-describedby="brush-instructions"></canvas>
        <span class="brush-cursor" aria-hidden="true" hidden></span>
      </div>
      <div class="brush-footer">
        <button type="button" class="primary" data-mask-download>${icon('download', 17)} Download PNG</button>
        <span class="mask-status" role="status"></span>
      </div>
    </section>`;

  const canvas = container.querySelector('canvas');
  const context = canvas.getContext('2d');
  const cursor = container.querySelector('.brush-cursor');
  const size = container.querySelector('#brush-size');
  const undo = container.querySelector('[data-mask-undo]');
  const compareButton = container.querySelector('[data-mask-compare]');
  const download = container.querySelector('[data-mask-download]');
  const status = container.querySelector('.mask-status');
  const modeButtons = [...container.querySelectorAll('[data-brush-mode]')];
  const strokes = [];
  let mode = 'erase';
  let compare = false;
  let stroke;
  let pointerId;
  let point = { x: width / 2, y: height / 2 };
  let frame;
  let url;
  let disposed = false;
  let exporting = false;

  function repaint() {
    composite(context, original, mask, compare);
  }

  function schedulePaint() {
    if (frame !== undefined) return;
    frame = requestAnimationFrame(() => {
      frame = undefined;
      repaint();
    });
  }

  function showCursor() {
    const percent = (dimension) => `${Number(size.value) * 100 / dimension}%`;
    cursor.style.left = `${point.x * 100 / width}%`;
    cursor.style.top = `${point.y * 100 / height}%`;
    cursor.style.width = percent(width);
    cursor.style.height = percent(height);
    cursor.hidden = compare;
  }

  function setCompare(enabled) {
    compare = enabled;
    compareButton.setAttribute('aria-pressed', String(enabled));
    cursor.hidden = true;
    schedulePaint();
  }

  function syncButtons() {
    undo.disabled = Boolean(stroke) || !strokes.length;
    download.disabled = Boolean(stroke) || exporting;
  }

  function begin() {
    if (compare) setCompare(false);
    stroke = { mode, radius: Number(size.value) / 2, points: [point] };
    paint(maskContext, stroke, point, point);
    showCursor();
    syncButtons();
    schedulePaint();
  }

  function move() {
    showCursor();
    if (!stroke) return;
    const previous = stroke.points.at(-1);
    if (point.x === previous.x && point.y === previous.y) return;
    stroke.points.push(point);
    paint(maskContext, stroke, previous, point);
    schedulePaint();
  }

  function finish() {
    if (!stroke) return;
    strokes.push(stroke);
    stroke = undefined;
    pointerId = undefined;
    syncButtons();
  }

  function pointerPoint(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(width - .5, (event.clientX - rect.left) * width / rect.width)),
      y: Math.max(0, Math.min(height - .5, (event.clientY - rect.top) * height / rect.height)),
    };
  }

  function undoStroke() {
    if (stroke || !strokes.length) return;
    strokes.pop();
    replay(maskContext, cutout, strokes, width, height);
    if (compare) setCompare(false);
    schedulePaint();
    syncButtons();
    status.textContent = 'Last brush stroke undone.';
    if (undo.disabled && document.activeElement !== canvas) canvas.focus({ preventScroll: true });
  }

  modeButtons.forEach(button => {
    button.onclick = () => {
      mode = button.dataset.brushMode;
      modeButtons.forEach(item => item.setAttribute('aria-pressed', String(item === button)));
      if (compare) setCompare(false);
    };
  });
  compareButton.onclick = () => setCompare(!compare);
  undo.onclick = undoStroke;
  size.oninput = () => {
    container.querySelector('output').textContent = `${size.value} px`;
    if (!cursor.hidden) showCursor();
  };

  canvas.onpointerdown = event => {
    if (stroke || exporting || event.button !== 0) return;
    event.preventDefault();
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
    pointerId = event.pointerId;
    point = pointerPoint(event);
    begin();
  };
  canvas.onpointermove = event => {
    if (pointerId !== undefined && event.pointerId !== pointerId) return;
    point = pointerPoint(event);
    move();
  };
  canvas.onpointerup = event => {
    if (event.pointerId !== pointerId) return;
    point = pointerPoint(event);
    move();
    finish();
  };
  canvas.onlostpointercapture = canvas.onpointercancel = event => {
    if (event.pointerId === pointerId) finish();
  };
  canvas.onpointerleave = canvas.onblur = () => { cursor.hidden = true; };
  canvas.onfocus = showCursor;
  canvas.onkeydown = event => {
    if (stroke || exporting) return;
    const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const direction = arrows[event.key];
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !event.shiftKey) {
      event.preventDefault();
      undoStroke();
    } else if (Array.isArray(direction)) {
      event.preventDefault();
      const step = event.shiftKey ? 1 : Math.max(2, Math.round(Number(size.value) / 4));
      point = {
        x: Math.max(0, Math.min(width - .5, point.x + direction[0] * step)),
        y: Math.max(0, Math.min(height - .5, point.y + direction[1] * step)),
      };
      showCursor();
    } else if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      if (!event.repeat) {
        begin();
        finish();
        status.textContent = mode === 'erase' ? 'Area erased.' : 'Area restored.';
      }
    }
  };

  download.onclick = async () => {
    if (stroke || exporting) return;
    exporting = true;
    syncButtons();
    status.textContent = 'Preparing PNG…';
    let exportImage;
    try {
      exportImage = makeCanvas(original.width, original.height);
      const exportContext = exportImage.getContext('2d');
      exportContext.scale(original.width / width, original.height / height);
      replay(exportContext, cutout, strokes, width, height);
      exportContext.resetTransform();
      exportContext.globalCompositeOperation = 'source-in';
      exportContext.drawImage(original, 0, 0);
      const png = await encodeCanvas(exportImage);
      if (disposed) return;
      if (url) URL.revokeObjectURL(url);
      url = URL.createObjectURL(png);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      status.textContent = 'PNG ready.';
    } catch (error) {
      status.textContent = error.message || 'Could not export the PNG. Try again.';
    } finally {
      if (exportImage) exportImage.width = exportImage.height = 1;
      exporting = false;
      if (!disposed) syncButtons();
    }
  };

  replay(maskContext, cutout, strokes, width, height);
  repaint();
  return () => {
    disposed = true;
    if (frame !== undefined) cancelAnimationFrame(frame);
    if (url) URL.revokeObjectURL(url);
    original.close();
    cutout.close();
    mask.width = mask.height = 1;
    canvas.width = canvas.height = 1;
  };
}
