// rise-lite exporter — packages a course into a SCORM 1.2 / SCORM 2004 / xAPI / Web zip.
//
// Output layout (files at the ZIP root, so an LMS finds the manifest immediately):
//   index.html            entry shell
//   lib/player.js|css      the generic runtime (same bytes for every course)
//   lib/blocks*.js         block renderers and styles, used by the player
//   lib/interactions.js    what happens when a learner uses a block
//   lib/scorm-api.js       SCORM/xAPI driver
//   lib/fonts.css|fonts/   the typefaces and their licences
//   data/course.js         THIS course, serialized to window.__COURSE__
//   media/...              only the assets this course references
//   imsmanifest.xml        (SCORM) | tincan.xml (xAPI) | neither (Web)
import fs from 'node:fs';
import path from 'node:path';
import { ZipArchive } from 'archiver';
import { PLAYER_SCRIPTS } from '../course/courseService.js';

export const FORMATS = { scorm12: 'SCORM 1.2', scorm2004: 'SCORM 2004', xapi: 'xAPI', web: 'Web page' };

function tpl(file, vars) {
  let s = fs.readFileSync(file, 'utf8');
  for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{{${k}}}`, () => v); // a function, so "$" in a title stays as typed
  return s;
}
function xmlEscape(s) {
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function slug(s) { return String(s || 'course').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'course'; }

// Collect media filenames actually referenced by the course.
// Walks through every lesson, block and part of a block, adding any value that points at
// `media/...`, so new kinds of block need no change here.
function referencedMedia(course) {
  const names = new Set();
  const walk = (v) => {
    if (typeof v === 'string') {
      if (v.startsWith('media/')) names.add(path.basename(v));
    } else if (Array.isArray(v)) {
      v.forEach(walk);
    } else if (v && typeof v === 'object') {
      for (const k of Object.keys(v)) walk(v[k]);
    }
  };
  walk(course.lessons);
  walk([course.canvasBgImage, course.coverImage]);
  return [...names];
}

export async function exportCourse({ course, mediaDir, runtimeDir, templatesDir, outDir, format }) {
  if (!FORMATS[format]) throw new Error(`Unknown export format: ${format}`);
  const activityId = `https://rise-lite.local/${course.id || slug(course.title)}`;

  // Draft lessons are authoring-only — drop them from the published package.
  // (Fall back to all lessons if filtering would leave an empty course.)
  const published = (course.lessons || []).filter((l) => !l.draft);
  const lessons = published.length ? published : (course.lessons || []);

  // Give the data model an activity id so the driver can report pass/fail.
  const model = { ...course, lessons, activityId };

  const files = []; // { href, source: {type:'string'|'file', value} }
  const add = (href, type, value) => files.push({ href, type, value });

  add('index.html', 'string', tpl(path.join(templatesDir, 'index.html'), {
    title: xmlEscape(course.title || 'Course'),
    scripts: PLAYER_SCRIPTS.map((name) => `<script src="lib/${name}"></script>`).join('\n  ')
  }));
  add('data/course.js', 'string', `window.__COURSE__ = ${JSON.stringify(model)};\n`);
  for (const name of [...PLAYER_SCRIPTS, 'player.css', 'blocks.css', 'fonts.css']) add(`lib/${name}`, 'file', path.join(runtimeDir, name));
  for (const name of fs.readdirSync(path.join(runtimeDir, 'fonts')).sort())
    if (/\.(woff2|txt)$/.test(name)) add(`lib/fonts/${name}`, 'file', path.join(runtimeDir, 'fonts', name));

  // Referenced media only (from the published lessons, so a draft-only asset is left out).
  for (const name of referencedMedia(model)) {
    const src = path.join(mediaDir, name);
    if (fs.existsSync(src)) add(`media/${name}`, 'file', src);
    else console.warn('  [warn] missing media, skipped:', name);
  }

  // Manifest / descriptor.
  if (format === 'scorm12' || format === 'scorm2004') {
    const fileList = files.map(f => `      <file href="${f.href}"/>`).join('\n');
    const template = format === 'scorm2004' ? 'imsmanifest2004.xml' : 'imsmanifest.xml';
    add('imsmanifest.xml', 'string', tpl(path.join(templatesDir, template), {
      identifier: 'MANIFEST-' + (course.id || slug(course.title)),
      title: xmlEscape(course.title || 'Course'),
      files: fileList
    }));
  } else if (format === 'xapi') {
    add('tincan.xml', 'string', tpl(path.join(templatesDir, 'tincan.xml'), {
      activityId: xmlEscape(activityId),
      title: xmlEscape(course.title || 'Course'),
      description: xmlEscape(course.description || course.title || 'Course')
    }));
  } else {
    add('README.txt', 'string',
      `${course.title || 'Course'}\n\nStandalone web package. Open index.html in a browser to run.\nNo LMS tracking is active in this build.\n`);
  }

  fs.mkdirSync(outDir, { recursive: true });
  const filename = `${slug(course.title)}-${format}.zip`;
  const zipPath = path.join(outDir, filename);

  await new Promise((resolve, reject) => {
    const output = fs.createWriteStream(zipPath);
    const archive = new ZipArchive({ zlib: { level: 9 } });
    output.on('close', resolve);
    archive.on('error', reject);
    archive.pipe(output);
    for (const f of files) {
      if (f.type === 'string') archive.append(f.value, { name: f.href });
      else archive.file(f.value, { name: f.href });
    }
    archive.finalize();
  });

  return { zipPath, filename };
}
