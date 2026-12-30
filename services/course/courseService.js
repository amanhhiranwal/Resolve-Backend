// The course document: a new one, the version learners see, and the preview page.
import crypto from 'node:crypto';
import { COURSE_TEMPLATES } from './courseTemplates.js';

const newId = () => crypto.randomUUID().slice(0, 13);

// The player's scripts, in the order they must load. The preview and every export use this list.
export const PLAYER_SCRIPTS = ['scorm-api.js', 'blocks.js', 'blocks-content.js', 'blocks-activities.js', 'interactions.js', 'player.js'];

const blank = (title) => [{ title, blocks: [] }];

// A new course: from a template, a single lesson ('microlearning'), or an empty course.
// Lessons, blocks and the parts inside blocks each get an id here.
export function newCourse(title, start = 'course') {
  const template = COURSE_TEMPLATES.find((t) => t.id === start);
  const lessons = template?.lessons || blank(start === 'microlearning' ? title : 'First lesson');
  return {
    id: 'course-' + Date.now().toString(36), title, description: template?.intro || '', ...template?.settings,
    lessons: structuredClone(lessons).map((lesson) => ({
      id: 'lesson-' + newId(), ...lesson, blocks: lesson.blocks.map((b) => ({ id: 'b-' + newId(), ...withIds(b) }))
    }))
  };
}
function withIds(block) {
  for (const value of Object.values(block)) {
    if (!Array.isArray(value)) continue;
    for (const part of value) {
      if (!part || typeof part !== 'object' || Array.isArray(part)) continue;
      part.id ??= newId();
      withIds(part);
    }
  }
  return block;
}

// Without an accent of its own a course takes its module's colour. The project id seeds the
// cover art, so it matches the one on the Courses page.
export function courseForLearners(project, module) {
  const course = JSON.parse(project.course_json);
  return { ...course, accent: course.accent || module?.color || undefined, coverSeed: project.id };
}

const escapeHtml = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// The preview page. "<" is escaped inside the script so course text can't close it.
export function previewPage(course, nonce, { print = false } = {}) {
  return `<!doctype html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${print ? '' : 'Preview: '}${escapeHtml(course.title)}</title>
<link rel="stylesheet" href="/runtime/player.css">
</head><body>
<div id="app"></div>
<script nonce="${nonce}">window.__MEDIA_BASE__ = "/"; window.__PRINT__ = ${print}; window.__COURSE__ = ${JSON.stringify(course).replace(/</g, '\\u003c')};</script>
${PLAYER_SCRIPTS.map((name) => `<script src="/runtime/${name}"></script>`).join('\n')}
</body></html>`;
}
