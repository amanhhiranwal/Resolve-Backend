// Works out what a file really is from its first bytes, so a web page or a script renamed
// to .png is refused. SVG isn't accepted: it can carry scripts.
import fs from 'node:fs/promises';

const ascii = (bytes, start, end) => bytes.toString('latin1', start, end);
const isIsoMedia = (b) => ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].includes(ascii(b, 4, 8));

const KINDS = [
  { extensions: ['.png'], test: (b) => ascii(b, 0, 8) === '\x89PNG\r\n\x1a\n' },
  { extensions: ['.jpg', '.jpeg'], test: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  { extensions: ['.gif'], test: (b) => /^GIF8[79]a/.test(ascii(b, 0, 6)) },
  { extensions: ['.webp'], test: (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP' },
  { extensions: ['.avif'], test: (b) => /^ftypavi[fs]/.test(ascii(b, 4, 12)) },
  { extensions: ['.mp4', '.m4v', '.mov'], test: isIsoMedia },
  { extensions: ['.webm'], test: (b) => b.readUInt32BE(0) === 0x1a45dfa3 },
  { extensions: ['.ogv', '.ogg'], test: (b) => ascii(b, 0, 4) === 'OggS' },
  { extensions: ['.mp3'], test: (b) => ascii(b, 0, 3) === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) },
  { extensions: ['.m4a'], test: isIsoMedia },
  { extensions: ['.wav'], test: (b) => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WAVE' },
  { extensions: ['.vtt'], test: (b) => b.toString('utf8').replace(/^\uFEFF/, '').startsWith('WEBVTT') },
  // Files for learners to download. They are always saved, never opened as a page.
  { extensions: ['.pdf'], download: true, test: (b) => ascii(b, 0, 5) === '%PDF-' },
  { extensions: ['.docx', '.xlsx', '.pptx', '.zip', '.3mf'], download: true, test: (b) => ascii(b, 0, 4) === 'PK\x03\x04' }
];

export const ACCEPTED = 'picture (PNG, JPG, GIF, WebP, AVIF), video (MP4, MOV, WebM, OGV), sound (MP3, M4A, WAV, OGG), captions (VTT) or document (PDF, Word, Excel, PowerPoint, ZIP, 3MF)';

export const isDownload = (extension) => !!KINDS.find((k) => k.extensions.includes(extension))?.download;

export async function matchesItsExtension(file, extension) {
  const kind = KINDS.find((k) => k.extensions.includes(extension));
  if (!kind) return false;
  const handle = await fs.open(file, 'r');
  try {
    const { buffer } = await handle.read(Buffer.alloc(16), 0, 16, 0);
    return kind.test(buffer);
  } finally {
    await handle.close();
  }
}
