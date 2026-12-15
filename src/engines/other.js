import { gunzip, gzip, unzip, zip as encodeZip } from 'fflate';
import { nameWithoutExtension, result, textResult } from './common.js';

function archive(operation, input, options) {
  return new Promise((resolve, reject) => operation(input, options, (error, data) => {
    if (error) reject(error);
    else resolve(data);
  }));
}

export async function zip(name, entries) {
  const files = Object.create(null);
  for (const { name: original, blob } of entries) {
    const safeName = original.split(/[\\/]/).pop();
    let filename = safeName;
    let copy = 1;
    while (Object.hasOwn(files, filename)) filename = `${copy++}-${safeName}`;
    files[filename] = new Uint8Array(await blob.arrayBuffer());
  }
  return result(name, await archive(encodeZip, files, { level: 6 }), 'application/zip');
}

export async function runOther(action, files, options) {
  const file = files[0];
  const name = nameWithoutExtension(file.name);
  if (action === 'zip') return [await zip('archive.zip', files.map(blob => ({ name: blob.name, blob })))];
  if (action === 'csv-json' || action === 'json-csv') {
    const { default: Papa } = await import('papaparse');
    if (action === 'csv-json') {
      const parsed = Papa.parse(await file.text(), { header: true, skipEmptyLines: 'greedy' });
      if (parsed.errors.length && parsed.errors.some(error => error.code !== 'UndetectableDelimiter')) throw new Error(parsed.errors[0].message);
      if (!parsed.meta.fields?.length) throw new Error('The file needs a header row.');
      return [textResult(`${name}.json`, JSON.stringify(parsed.data, null, 2), 'application/json')];
    }
    const rows = JSON.parse(await file.text());
    if (!Array.isArray(rows) || !rows.length || rows.some(row => !row || typeof row !== 'object')) {
      throw new Error('Choose a JSON file containing a non-empty array of rows.');
    }
    const records = rows.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [
      key, value && typeof value === 'object' ? JSON.stringify(value) : value,
    ])));
    const columns = [...new Set(records.flatMap(Object.keys))];
    if (!columns.length) throw new Error('No columns were found.');
    return [textResult(`${name}.csv`, Papa.unparse(records, { columns, escapeFormulae: true }), 'text/csv;charset=utf-8')];
  }
  if (action === 'json-pretty' || action === 'json-min') {
    return [textResult(`${name}-${action === 'json-min' ? 'minified' : 'formatted'}.json`,
      JSON.stringify(JSON.parse(await file.text()), null, action === 'json-min' ? 0 : 2), 'application/json')];
  }
  if (action === 'unbase64') {
    const decoded = atob((await file.text()).replace(/\s/g, ''));
    return [result(options.filename.trim().split(/[\\/]/).pop() || 'decoded.bin', Uint8Array.from(decoded, char => char.charCodeAt(0)))];
  }

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (action === 'unzip') {
    let size = 0;
    let count = 0;
    const entries = await archive(unzip, bytes, { filter: entry => {
      if (entry.name.endsWith('/')) return false;
      size += entry.originalSize;
      if (++count > 250 || size > 150 * 1024 * 1024) throw new Error('This archive expands beyond the browser limit (250 files or 150 MB).');
      return true;
    } });
    if (!Object.keys(entries).length) throw new Error('This archive has no files to extract.');
    return Object.entries(entries).map(([filename, data]) => result(filename, data));
  }
  if (action === 'gzip') return [result(`${file.name}.gz`, await archive(gzip, bytes, { level: 6 }), 'application/gzip')];
  if (action === 'gunzip') {
    if (bytes.length < 18) throw new Error('This file is not a valid GZIP archive.');
    if (new DataView(bytes.buffer).getUint32(bytes.length - 4, true) > 150 * 1024 * 1024) {
      throw new Error('This archive expands beyond the 150 MB browser limit.');
    }
    return [result(name, await archive(gunzip, bytes, {}))];
  }
  if (action === 'base64') {
    if (bytes.length > 16 * 1024 * 1024) throw new Error('Base64 encoding supports files up to 16 MB.');
    let raw = '';
    for (let start = 0; start < bytes.length; start += 8192) raw += String.fromCharCode(...bytes.subarray(start, start + 8192));
    return [textResult(`${name}.base64.txt`, btoa(raw))];
  }
  if (action === 'checksum') {
    const digest = await crypto.subtle.digest(options.algorithm, bytes);
    const hex = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    return [textResult(`${name}.${options.algorithm.toLowerCase()}.txt`, `${hex}\n`)];
  }
  throw new Error('This tool could not be loaded.');
}
