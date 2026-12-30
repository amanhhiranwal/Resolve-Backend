// The shape a course has to have. The editor always sends this shape. Anything else is refused,
// because one malformed value could stop the page from opening for everyone who sees the course.
//
// A block is a flat record: text, numbers and yes/no values, plus the lists named here. A new
// block type that keeps a list under another name needs that name added.
import { badRequest } from '../../utils/httpErrors.js';

const LISTS = new Set([
  'accept', 'cards', 'choices', 'cols', 'groups', 'items', 'markers', 'messages', 'options', 'pairs',
  'points', 'questions', 'rows', 'scenes', 'steps', 'tabs'
]);
const FILES = new Set(['src', 'poster', 'captions', 'photo', 'frontSrc', 'backSrc', 'bgImage', 'headerImage', 'coverImage', 'canvasBgImage']);
const NUMBERS = new Set(['x', 'y', 'level', 'draw', 'passingScore']);
const MAX_DEPTH = 4; // a survey's questions hold options; nothing goes deeper than that today

const isRecord = (value) => !!value && typeof value === 'object' && !Array.isArray(value);
const isText = (value) => typeof value === 'string';
const isEmpty = (value) => value === undefined || value === null || value === '';
const isId = (value) => isText(value) && /^[\w.-]{1,100}$/.test(value);
const refuse = (what) => { throw badRequest(`The course couldn’t be read: ${what}.`); };

// One value that isn't a list. Files are always ones uploaded here, never another address.
function checkValue(key, value) {
  if (isEmpty(value)) return;
  if (typeof value === 'object') refuse(`“${key}” has the wrong kind of value`);
  if (FILES.has(key) && !(isText(value) && /^media\/[\w.-]+$/.test(value))) refuse(`“${key}” isn’t an uploaded file`);
  if (NUMBERS.has(key) && typeof value !== 'number') refuse(`“${key}” must be a number`);
}

function checkFields(record, depth = 0) {
  if (depth > MAX_DEPTH) refuse('it is nested too deeply');
  for (const [key, value] of Object.entries(record)) {
    if (LISTS.has(key)) checkList(key, value, record.type, depth);
    else if (key === 'answers') checkTexts(key, value);
    else checkValue(key, value);
  }
}
function checkList(key, value, blockType, depth) {
  if (isEmpty(value)) return;
  if (!Array.isArray(value)) refuse(`“${key}” must be a list`);
  if (key === 'rows' && blockType === 'table') return value.forEach((row) => checkTexts('rows', row ?? 0));
  if (key === 'choices' && value.every(isText)) return; // how the oldest courses kept them
  for (const item of value) {
    if (!isRecord(item)) refuse(`“${key}” has an item that can’t be used`);
    checkFields(item, depth + 1);
  }
}
function checkTexts(key, value) {
  if (!isEmpty(value) && !(Array.isArray(value) && value.every(isText))) refuse(`“${key}” must be a list of texts`);
}

// `needsId` is false for a block saved for reuse: it gets an id when it is added to a course.
export function checkBlock(block, { needsId = true } = {}) {
  if (!isRecord(block) || !isText(block.type) || !/^[a-z]{1,40}$/i.test(block.type)) refuse('one of its blocks can’t be used');
  if (needsId && !isId(block.id)) refuse('one of its blocks has no proper id');
  checkFields(block);
}

function checkLesson(lesson) {
  if (!isRecord(lesson) || !isId(lesson.id) || !Array.isArray(lesson.blocks)) refuse('one of its lessons can’t be used');
  const { blocks, ...details } = lesson;
  for (const [key, value] of Object.entries(details)) checkValue(key, value);
  blocks.forEach((block) => checkBlock(block));
}

export function checkCourse(course) {
  if (!isRecord(course) || !Array.isArray(course.lessons) || !course.lessons.length) refuse('it has no lessons');
  if (!isEmpty(course.id) && !isId(course.id)) refuse('its id can’t be used');
  const { lessons, ...details } = course;
  for (const [key, value] of Object.entries(details)) checkValue(key, value);
  for (const key of ['accent', 'canvasBg']) if (!isEmpty(course[key]) && !isText(course[key])) refuse(`“${key}” must be a colour`);
  lessons.forEach(checkLesson);
}
