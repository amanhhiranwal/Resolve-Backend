// Exports backend/projects/default/course.json from the command line:  npm run export -- web
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, config } from '../config/config.js';
import { exportCourse } from '../services/export/exportService.js';

const folder = path.join(ROOT, 'projects', 'default');
const { zipPath } = await exportCourse({
  course: JSON.parse(fs.readFileSync(path.join(folder, 'course.json'), 'utf8')),
  format: process.argv[2] || 'scorm12', outDir: path.join(ROOT, 'dist'),
  mediaDir: config.mediaDir, runtimeDir: config.runtimeDir, templatesDir: config.templatesDir
});
console.log('Exported to', zipPath);
