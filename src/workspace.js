import { icon } from './icons.js';

const escape = value => String(value).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
const sizeLabel = size => size >= 1024 * 1024 ? `${(size / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(size / 1024))} KB`;
const models = new Set(['background', 'ocr', 'transcribe']);
const totalLimit = 100 * 1024 * 1024;

function fieldMarkup({ key, label, value, type, min, max, step, options }) {
  const id = `setting-${key}`;
  const control = type === 'select'
    ? `<select id="${id}" name="${key}">${options.map(option => `<option value="${escape(option)}">${escape(option)}</option>`).join('')}</select>`
    : `<input id="${id}" name="${key}" type="${type}" value="${escape(value)}" ${type === 'number' ? `min="${min}" max="${max}" step="${step}" required` : ''}>`;
  return `<div class="field"><label for="${id}">${escape(label)}</label>${control}</div>`;
}

async function processTool(tool, files, options, progress) {
  const { action, category } = tool;
  if (category === 'pdf') return (await import('./engines/pdf.js')).runPdf(action, files, options, progress);
  if (category === 'image') return (await import('./engines/image.js')).runImage(action, files[0], options, progress);
  if (category === 'other') return (await import('./engines/other.js')).runOther(action, files, options);
  return (await import('./engines/media.js')).runMedia(action, files, options, progress);
}

export function openWorkspace(dialog, tool, category, trigger, onClose) {
  const minimum = tool.action === 'merge-pdf' || tool.action === 'merge-audio' ? 2 : 1;
  const formatHint = tool.accept ? tool.accept.replaceAll('.', '').toUpperCase().split(',').join(', ') : 'Any file type';
  const note = tool.action === 'compress-pdf' ? 'Compression turns pages into images. Selectable text, links, and form fields will be lost.'
    : tool.action === 'sign-pdf' ? 'Adds a visual signature. It does not apply a certificate or digital seal.'
    : tool.action === 'background' ? 'The model is tuned for portraits and may miss other subjects. Its first run downloads model files.'
    : models.has(tool.action) ? 'The first run downloads model files. Your file is processed in this browser.' : '';
  dialog.className = 'workspace-dialog';
  dialog.innerHTML = `
    <div class="workspace-header">
      <span class="tool-icon">${icon(tool.icon, 24)}</span>
      <div><span class="tool-context">${category.label}</span><h2 id="tool-title">${tool.name}</h2></div>
      <button type="button" class="icon-button dialog-close" aria-label="Close tool">${icon('close')}</button>
    </div>
    <form class="workspace-form">
      <p class="workspace-description">${tool.description}</p>
      <div class="drop-zone">
        <input class="file-input" id="tool-files" type="file" ${tool.accept ? `accept="${tool.accept}"` : ''} ${tool.multiple ? 'multiple' : ''} aria-describedby="file-formats">
        <label for="tool-files">${icon('upload', 22)}<strong>Choose ${tool.multiple ? 'files' : 'a file'}</strong><span>or drag and drop ${tool.multiple ? 'them' : 'it'} here</span></label>
        <small id="file-formats">${formatHint} · 100 MB total</small>
      </div>
      ${tool.camera ? `<div class="camera-input"><input class="file-input" id="camera-file" type="file" accept="image/*" capture="environment"><label class="secondary" for="camera-file">${icon('camera', 17)} Use camera</label></div>` : ''}
      <div class="selected-files"></div>
      ${tool.fields.length ? `<div class="fields">${tool.fields.map(fieldMarkup).join('')}</div>` : ''}
      ${note ? `<p class="tool-note">${icon('info', 16)}<span>${note}</span></p>` : ''}
      <div class="tool-feedback" role="status" aria-live="polite"></div>
      <div class="tool-results"></div>
      <div class="workspace-actions"><span>${icon('lock', 15)} No file upload</span><button type="submit" class="primary run-tool" disabled>Run tool ${icon('arrow', 17)}</button></div>
    </form>`;

  const form = dialog.querySelector('form');
  const drop = form.querySelector('.drop-zone');
  const picker = form.querySelector('#tool-files');
  const camera = form.querySelector('#camera-file');
  const selected = form.querySelector('.selected-files');
  const feedback = form.querySelector('.tool-feedback');
  const outputs = form.querySelector('.tool-results');
  const run = form.querySelector('.run-tool');
  let files = [];
  let urls = [];
  let disposeEditor;
  let busy = false;
  let dragDepth = 0;

  function report(message, state = '') {
    feedback.textContent = message;
    feedback.dataset.state = state;
  }

  function clearOutputs() {
    disposeEditor?.();
    disposeEditor = undefined;
    urls.forEach(url => URL.revokeObjectURL(url));
    urls = [];
    outputs.replaceChildren();
  }

  function renderFiles() {
    selected.innerHTML = files.map((file, index) => `
      <div class="file-row">
        ${icon('document', 18)}<span class="filename">${escape(file.name)}</span><small>${sizeLabel(file.size)}</small>
        ${files.length > 1 ? `
          <button type="button" class="icon-button" data-move="-1" data-index="${index}" aria-label="Move ${escape(file.name)} up" ${index === 0 ? 'disabled' : ''}>${icon('up', 16)}</button>
          <button type="button" class="icon-button" data-move="1" data-index="${index}" aria-label="Move ${escape(file.name)} down" ${index === files.length - 1 ? 'disabled' : ''}>${icon('down', 16)}</button>` : ''}
        <button type="button" class="icon-button" data-remove="${index}" aria-label="Remove ${escape(file.name)}">${icon('close', 16)}</button>
      </div>`).join('');
    run.disabled = files.length < minimum;
  }

  function addFiles(incoming, fromCamera = false) {
    const added = Array.from(incoming);
    if (!added.length || busy) return;
    const extensions = tool.accept?.split(',') || [];
    const invalid = added.find(file => extensions.length && !extensions.some(ext => file.name.toLowerCase().endsWith(ext))
      && !(fromCamera && file.type.startsWith('image/')));
    if (invalid) {
      report(`“${invalid.name}” is not a supported format for this tool.`, 'error');
      return;
    }
    if (added.length > 1 && !tool.multiple) {
      report('Choose one file at a time for this tool.', 'error');
      return;
    }
    const next = tool.multiple ? [...files, ...added] : added;
    if (next.length > 50 || next.reduce((sum, file) => sum + file.size, 0) > totalLimit) {
      report('Choose up to 50 files and keep the total size below 100 MB.', 'error');
      return;
    }
    files = next;
    clearOutputs();
    renderFiles();
    report(files.length < minimum ? `Add at least ${minimum} files to continue.` : `${files.length} ${files.length === 1 ? 'file' : 'files'} ready.`);
  }

  picker.onchange = () => { addFiles(picker.files); picker.value = ''; };
  if (camera) camera.onchange = () => { addFiles(camera.files, true); camera.value = ''; };
  dialog.ondragover = event => event.preventDefault();
  dialog.ondrop = event => event.preventDefault();
  drop.ondragenter = event => { event.preventDefault(); dragDepth++; if (!busy) drop.classList.add('drag-active'); };
  drop.ondragleave = () => { if (--dragDepth <= 0) { dragDepth = 0; drop.classList.remove('drag-active'); } };
  drop.ondrop = event => {
    event.preventDefault();
    dragDepth = 0;
    drop.classList.remove('drag-active');
    addFiles(event.dataTransfer.files);
  };

  selected.onclick = event => {
    if (busy) return;
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-remove')) {
      files.splice(Number(button.dataset.remove), 1);
      report(files.length >= minimum ? `${files.length} ${files.length === 1 ? 'file' : 'files'} ready.` : `Choose ${minimum === 1 ? 'a file' : `at least ${minimum} files`} to continue.`);
      renderFiles();
      (selected.querySelector('[data-remove]') || picker).focus();
    } else {
      const index = Number(button.dataset.index);
      const next = index + Number(button.dataset.move);
      [files[index], files[next]] = [files[next], files[index]];
      renderFiles();
      const sameDirection = selected.querySelector(`[data-index="${next}"][data-move="${button.dataset.move}"]:not(:disabled)`);
      (sameDirection || selected.querySelector(`[data-remove="${next}"]`)).focus();
    }
    clearOutputs();
  };
  form.addEventListener('input', event => {
    if (event.target.closest('.fields') && outputs.childElementCount) {
      clearOutputs();
      report('Options changed. Run the tool again to update the result.');
    }
  });

  function showResults(results) {
    outputs.innerHTML = '<h3>Results</h3>';
    for (const item of results) {
      const url = URL.createObjectURL(item.blob);
      urls.push(url);
      if (results.length === 1 && item.blob.type.startsWith('image/')) {
        const preview = document.createElement('img');
        preview.src = url;
        preview.alt = `Preview of ${item.name}`;
        preview.className = 'image-preview';
        outputs.append(preview);
      }
      if (results.length === 1 && item.text) {
        const preview = document.createElement('pre');
        preview.className = 'text-preview';
        preview.textContent = item.text.slice(0, 3000);
        if (item.text.length > 3000) preview.textContent += '\n…';
        outputs.append(preview);
      }
      const link = document.createElement('a');
      link.className = 'download';
      link.href = url;
      link.download = item.name.split(/[\\/]/).pop();
      link.innerHTML = `${icon('download', 17)}<span>${escape(item.name)}</span><small>${sizeLabel(item.blob.size)}</small>`;
      outputs.append(link);
    }
  }

  form.onsubmit = async event => {
    event.preventDefault();
    if (busy || files.length < minimum) return;
    const options = { ...tool.preset };
    for (const field of tool.fields) {
      const control = form.elements.namedItem(field.key);
      options[field.key] = field.type === 'number' ? Number(control.value) : control.value;
    }
    busy = true;
    clearOutputs();
    form.setAttribute('aria-busy', 'true');
    dialog.querySelectorAll('button, input, select').forEach(control => { control.dataset.wasDisabled = String(control.disabled); control.disabled = true; });
    report('Preparing your file…', 'working');
    try {
      const results = await processTool(tool, files, options, message => report(message, 'working'));
      if (tool.action === 'background') {
        const { openMaskEditor } = await import('./mask-editor.js');
        disposeEditor = await openMaskEditor(outputs, files[0], results[0]);
        report('The cutout is ready. Refine it with a brush or download it as PNG.', 'success');
        outputs.querySelector('h3').focus();
      } else {
        showResults(results);
        report(`${results.length === 1 ? 'Your file is' : `${results.length} files are`} ready to download.`, 'success');
        outputs.querySelector('a')?.focus();
      }
    } catch (error) {
      report(error?.message || 'Processing failed. Check the file and try again.', 'error');
    } finally {
      busy = false;
      form.removeAttribute('aria-busy');
      dialog.querySelectorAll('[data-was-disabled]').forEach(control => {
        control.disabled = control.dataset.wasDisabled === 'true';
        delete control.dataset.wasDisabled;
      });
      if (!outputs.childElementCount) run.focus();
    }
  };

  dialog.querySelector('.dialog-close').onclick = () => dialog.close();
  dialog.oncancel = event => { if (busy) event.preventDefault(); };
  dialog.onclose = () => {
    clearOutputs();
    dialog.replaceChildren();
    if (onClose) onClose();
    else trigger?.focus();
  };
  dialog.showModal();
  picker.focus();
}
