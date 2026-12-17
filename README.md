# Ravenfiles

Ravenfiles is a file toolkit for PDFs, images, video, audio, and archives. The catalog includes separate entries for supported conversion pairs and common resize, crop, and media presets.

## Privacy model

Ravenfiles is a static, client-only application. It has no API route, database, analytics script, upload endpoint, or server-side file processing. PDF, image, archive, audio, and video bytes stay in the browser and are handled with browser APIs, WebAssembly, and Web Workers.

- The app stores only theme choice, favorite tool IDs, and recent tool IDs in `localStorage`. It never stores file contents there.
- OCR assets are bundled with the site. Background removal and transcription download public model assets from Hugging Face when first used. The selected file is processed locally and is not sent with those requests.
- A normal GitHub Pages request can still expose standard connection metadata to GitHub. That is separate from file processing, and Ravenfiles does not add tracking scripts.
- Use the app offline for tools that do not need a model or remote asset. AI model features need their model files available in the browser.
- Deploy with the included workflow. Review the workflow and dependency updates before changing the privacy model.

- Use a current browser with WebAssembly and Web Workers. Checksum generation requires HTTPS or localhost.
- The combined input limit is 100 MB. Media processing and on-device models can require substantially more memory than the input size.
- Background removal uses a portrait segmentation model. Transcription uses Whisper Tiny; review its text and timestamps before reuse.
- PDF compression rasterizes the original pages. Visual PDF signatures are not certificate-backed digital signatures.
- The scan tool converts camera captures or existing photos into a PDF. Phone camera access depends on browser and device support.
