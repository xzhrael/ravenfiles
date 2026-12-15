import { encodeCanvas, makeCanvas, nameWithoutExtension, result, textResult } from './common.js';

async function readPdf(file, renderPages) {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const assets = new URL(`${import.meta.env.BASE_URL}pdf-assets/`, document.baseURI);
  const loading = pdfjs.getDocument({
    data: await file.arrayBuffer(),
    isEvalSupported: false,
    cMapUrl: new URL('cmaps/', assets).href,
    iccUrl: new URL('iccs/', assets).href,
    standardFontDataUrl: new URL('standard_fonts/', assets).href,
    wasmUrl: new URL('wasm/', assets).href,
    stopAtErrors: renderPages,
  });
  try {
    return await loading.promise;
  } catch (error) {
    try { await loading.destroy?.(); } catch {}
    throw error;
  }
}

async function renderPage(page, dpi) {
  let canvas;
  try {
    const viewport = page.getViewport({ scale: dpi / 72 });
    canvas = makeCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    await page.render({ canvas, viewport, background: '#ffffff' }).promise;
    // PDF.js can resolve the render with a null image when decoding an XObject fails.
    for (const objects of [page.objs, page.commonObjs]) {
      for (const [id, data] of objects) {
        if (data === null && /(?:^|_)img_p\d+_/.test(id)) {
          throw new Error('An embedded image could not be decoded.');
        }
      }
    }
    return canvas;
  } catch (error) {
    if (canvas) canvas.width = canvas.height = 1;
    throw new Error(`Page ${page.pageNumber} could not be rendered. ${error.message}`, { cause: error });
  } finally {
    page.cleanup();
  }
}

function parsePages(value, max) {
  if (!/^\s*\d+(?:\s*-\s*\d+)?(?:\s*,\s*\d+(?:\s*-\s*\d+)?)*\s*$/.test(value)) {
    throw new Error('Enter page numbers or ranges, such as 3,1,4-6.');
  }
  const pages = [];
  for (const range of value.split(',')) {
    const [start, end = start] = range.split('-').map(Number);
    if (start < 1 || end > max || start > end || pages.length + end - start > 999) {
      throw new Error(`Choose up to 1,000 pages within the range 1–${max}.`);
    }
    for (let page = start; page <= end; page++) pages.push(page - 1);
  }
  return pages;
}

export async function runPdf(action, files, options, progress) {
  const file = files[0];
  const name = nameWithoutExtension(file.name);
  if (['pdf-text', 'pdf-images', 'compress-pdf', 'ocr'].includes(action)) {
    return readOrRender(action, file, name, options, progress);
  }

  const { PDFDocument, PDFName, StandardFonts, degrees, rgb } = await import('pdf-lib');
  const load = async input => PDFDocument.load(await input.arrayBuffer(), { updateMetadata: action !== 'metadata-pdf' });
  const save = async (pdf, filename) => result(filename, await pdf.save(), 'application/pdf');
  const output = `${name}-${action.replace('-pdf', '')}.pdf`;

  if (action === 'merge-pdf') {
    const merged = await PDFDocument.create();
    for (const item of files) {
      const source = await load(item);
      for (const page of await merged.copyPages(source, source.getPageIndices())) merged.addPage(page);
    }
    return [await save(merged, 'merged.pdf')];
  }
  if (action === 'scan' || action === 'images-pdf') {
    const pdf = await PDFDocument.create();
    for (const item of files) {
      const bitmap = await createImageBitmap(item);
      try {
        const canvas = makeCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext('2d');
        context.fillStyle = 'white';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(bitmap, 0, 0);
        const jpeg = await encodeCanvas(canvas, 'jpg');
        const image = await pdf.embedJpg(await jpeg.arrayBuffer());
        const size = image.scaleToFit(559, 806);
        const page = pdf.addPage([595, 842]);
        page.drawImage(image, { ...size, x: (595 - size.width) / 2, y: (842 - size.height) / 2 });
      } finally {
        bitmap.close();
      }
    }
    return [await save(pdf, action === 'scan' ? 'document-scan.pdf' : 'images.pdf')];
  }
  if (action === 'text-pdf') {
    const pdf = await PDFDocument.create();
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    const input = await file.text();
    let page = pdf.addPage([595, 842]);
    let y = 795;
    for (const line of input.replace(/\t/g, '    ').split(/\r?\n/)) {
      let remaining = line;
      do {
        if (y < 38) { page = pdf.addPage([595, 842]); y = 795; }
        let end = Math.min(remaining.length, 120);
        while (end > 1 && font.widthOfTextAtSize(remaining.slice(0, end), 11) > 519) end--;
        page.drawText(remaining.slice(0, end), { x: 38, y, size: 11, font });
        remaining = remaining.slice(end);
        y -= 15;
      } while (remaining);
    }
    return [await save(pdf, `${name}.pdf`)];
  }

  const pdf = await load(file);
  const pages = pdf.getPages();
  if (action === 'split-pdf') {
    const { zip } = await import('./other.js');
    const entries = [];
    for (const index of pdf.getPageIndices()) {
      progress(`Splitting page ${index + 1} of ${pages.length}…`);
      const outputPdf = await PDFDocument.create();
      const [page] = await outputPdf.copyPages(pdf, [index]);
      outputPdf.addPage(page);
      entries.push(await save(outputPdf, `page-${index + 1}.pdf`));
    }
    return [await zip(`${name}-pages.zip`, entries)];
  }
  if (action === 'organize-pdf' || action === 'extract-pdf') {
    const outputPdf = await PDFDocument.create();
    for (const index of parsePages(options.pages, pages.length)) {
      const [page] = await outputPdf.copyPages(pdf, [index]);
      outputPdf.addPage(page);
    }
    return [await save(outputPdf, output)];
  }
  if (action === 'rotate-pdf') {
    for (const page of pages) page.setRotation(degrees((page.getRotation().angle + Number(options.angle)) % 360));
  }
  if (action === 'metadata-pdf') {
    for (const key of ['Title', 'Author', 'Subject', 'Creator', 'Producer', 'Keywords', 'CreationDate', 'ModDate']) {
      pdf.context.lookup(pdf.context.trailerInfo.Info)?.delete(PDFName.of(key));
    }
    return [result(output, await pdf.save(), 'application/pdf')];
  }
  if (action === 'fill-pdf' || action === 'flatten-pdf') {
    const form = pdf.getForm();
    if (!form.getFields().length) throw new Error('This PDF has no interactive form fields.');
    if (action === 'flatten-pdf') form.flatten();
    else {
      const values = JSON.parse(options.values);
      if (!values || Array.isArray(values) || typeof values !== 'object' || !Object.keys(values).length) {
        throw new Error('Enter a JSON object with field names and text values.');
      }
      for (const [key, value] of Object.entries(values)) form.getTextField(key).setText(String(value ?? ''));
      form.updateFieldAppearances();
    }
  }
  if (action === 'sign-pdf') {
    const page = pages[options.page - 1];
    if (!page || !options.signature.trim()) throw new Error('Enter a signature and an existing page number.');
    const font = await pdf.embedFont(StandardFonts.TimesRomanItalic);
    const x = page.getWidth() * options.x / 100;
    const size = Math.min(28, (page.getWidth() - x - 8) / font.widthOfTextAtSize(options.signature, 1));
    if (size < 6) throw new Error('Move the signature left or use a shorter signature.');
    page.drawText(options.signature, { x, y: page.getHeight() * options.y / 100 + 4, size, font });
  }
  if (action === 'number-pdf' || action === 'watermark-pdf') {
    const font = await pdf.embedFont(StandardFonts.Helvetica);
    for (const [index, page] of pages.entries()) {
      if (action === 'number-pdf') {
        const label = String(index + 1);
        page.drawText(label, { x: (page.getWidth() - font.widthOfTextAtSize(label, 10)) / 2, y: 15, size: 10, font });
      } else {
        if (!options.watermark.trim()) throw new Error('Enter a watermark.');
        const size = Math.min(46, page.getWidth() * .7 / font.widthOfTextAtSize(options.watermark, 1));
        page.drawText(options.watermark, { x: page.getWidth() * .14, y: page.getHeight() * .38, size, font, rotate: degrees(26), opacity: .22, color: rgb(.35, .35, .35) });
      }
    }
  }
  return [await save(pdf, output)];
}

async function readOrRender(action, file, name, options, progress) {
  const language = { English: 'eng', Indonesian: 'ind', Spanish: 'spa', French: 'fra', German: 'deu' }[options.language];
  const pdf = action !== 'ocr' || /\.pdf$/i.test(file.name) ? await readPdf(file, action !== 'pdf-text') : null;
  let worker;
  try {
    if (action === 'ocr') {
      const { createWorker } = await import('tesseract.js');
      const asset = path => new URL(`${import.meta.env.BASE_URL}${path}`, document.baseURI).href;
      worker = await createWorker(language, 1, {
        workerPath: asset('tesseract-assets/worker.min.js'),
        corePath: asset('tesseract-assets/'),
        langPath: asset(`tesseract-assets/${language}/4.0.0_best_int/`),
        logger: info => progress(`${info.status} (${Math.round(info.progress * 100)}%).`),
      });
      if (!pdf) return [textResult(`${name}-ocr.txt`, (await worker.recognize(file)).data.text)];
    }
    const texts = [];
    const images = [];
    let outputPdf;
    if (action === 'compress-pdf') {
      const { PDFDocument } = await import('pdf-lib');
      outputPdf = await PDFDocument.create();
    }
    for (let index = 1; index <= pdf.numPages; index++) {
      progress(`Processing page ${index} of ${pdf.numPages}…`);
      const page = await pdf.getPage(index);
      if (action === 'pdf-text') {
        const { items } = await page.getTextContent();
        texts.push(items.map(item => `${item.str ?? ''}${item.hasEOL ? '\n' : ' '}`).join('').trim());
        continue;
      }
      const canvas = await renderPage(page, options.dpi || 160);
      try {
        if (action === 'ocr') texts.push((await worker.recognize(canvas)).data.text.trim());
        else if (outputPdf) {
          const jpeg = await encodeCanvas(canvas, 'jpg', options.quality / 100);
          const image = await outputPdf.embedJpg(await jpeg.arrayBuffer());
          const { width, height } = page.getViewport({ scale: 1 });
          outputPdf.addPage([width, height]).drawImage(image, { x: 0, y: 0, width, height });
        } else {
          images.push(result(`page-${index}.${options.format}`, await encodeCanvas(canvas, options.format)));
        }
      } finally { canvas.width = canvas.height = 1; }
    }
    if (outputPdf) {
      const bytes = await outputPdf.save();
      if (bytes.length >= file.size) throw new Error('These settings did not reduce the file size. Try a lower resolution or quality.');
      return [result(`${name}-compressed.pdf`, bytes, 'application/pdf')];
    }
    if (images.length > 1) {
      const { zip } = await import('./other.js');
      return [await zip(`${name}-${options.format}.zip`, images)];
    }
    if (images.length) return images;
    const text = texts.join('\n\n').trim();
    if (!text) throw new Error('No text was found. Use OCR for scanned pages without selectable text.');
    return [textResult(`${name}.txt`, text)];
  } finally {
    await worker?.terminate();
    if (typeof pdf?.destroy === 'function') await pdf.destroy();
    else pdf?.cleanup?.();
  }
}
