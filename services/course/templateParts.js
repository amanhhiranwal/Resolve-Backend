// Short ways to write the blocks that course templates use (see courseTemplates.js).
// They hold the same data as blocks made in the editor; ids are added when a course is made.
const p = (text) => `<p>${text}</p>`;
const choicesFrom = (texts) => texts.map((text, i) => ({ id: 'c' + (i + 1), text }));

export const heading = (text) => ({ type: 'heading', level: 2, text });
export const text = (...paragraphs) => ({ type: 'text', html: paragraphs.map(p).join('') });
export const statement = (line, variant = 'statement') => ({ type: 'text', variant, html: p(line) });
export const picture = (variant = '', html = '') => ({ type: 'image', src: '', alt: '', caption: '', variant, html });
export const video = () => ({ type: 'video', src: '', caption: '' });

export const list = (variant, ...items) => ({ type: 'list', variant, items: items.map((item) => ({ html: p(item) })) });
export const callout = (label, body, variant = '') => ({ type: 'callout', variant, label, html: p(body) });
export const table = (...rows) => ({ type: 'table', header: true, rows });
export const process = (...steps) => ({ type: 'process', steps: steps.map(([title, body]) => ({ title, body: p(body) })) });
export const accordion = (...items) => ({ type: 'accordion', items: items.map(([title, body]) => ({ title, body: p(body) })) });
export const flashcards = (variant, ...cards) => ({ type: 'flashcards', variant, cards: cards.map(([front, back]) => ({ front, back })) });
export const cards = (variant, ...items) => ({ type: 'cards', variant, items: items.map(([title, body, sub = '']) => ({ title, sub, html: p(body) })) });
export const diagram = (variant, ...items) => ({ type: 'diagram', variant, items: items.map(([title, note = '']) => ({ title, text: note })) });
export const compare = (...cols) => ({
  type: 'compare', cols: cols.map(([title, tone, ...points]) => ({ title, tone, html: `<ul>${points.map((point) => `<li>${point}</li>`).join('')}</ul>` }))
});
export const intro = ({ title, body, level = 1, minutes, pointsTitle = 'You will learn to', points }) => ({
  type: 'intro', title, html: p(body), level, minutes, pointsTitle, points: points.map((point) => ({ text: point }))
});

export const sorting = (title, groups) => ({
  type: 'sorting', title,
  groups: Object.keys(groups).map((name, i) => ({ id: 'g' + i, name })),
  items: Object.values(groups).flatMap((names, i) => names.map((name) => ({ text: name, group: 'g' + i })))
});
export const continueButton = (label = 'Continue', wait = false) => ({ type: 'continue', label, wait });
export const reflection = (question) => ({
  type: 'survey', variant: 'panel', title: '', button: 'Save my answer', thanks: '', questions: [{ kind: 'text', text: question }]
});
export const feedback = () => ({
  type: 'survey', title: 'How was this course?', button: 'Send feedback', thanks: p('Thank you. We read every answer.'),
  questions: [{ kind: 'scale', text: 'How ready do you feel to do this yourself?', low: 'Not ready', high: 'Ready now' }, { kind: 'text', text: 'What was still unclear?' }]
});

// Questions. `right` is the place of the right choice, counted from 1 (a list of them for `chooseAll`).
export const question = (ask, texts, right, hint = '') =>
  ({ type: 'quiz', kind: 'single', question: ask, choices: choicesFrom(texts), answer: 'c' + right, wrongText: hint });
export const chooseAll = (ask, texts, right, hint = '') =>
  ({ type: 'quiz', kind: 'multi', question: ask, choices: choicesFrom(texts), answer: 'c' + right[0], answers: right.map((n) => 'c' + n), wrongText: hint });
export const typeAnswer = (ask, ...accepted) => ({ type: 'quiz', kind: 'blank', question: ask, accept: accepted.map((answer) => ({ text: answer })) });
export const matchPairs = (ask, ...pairs) => ({ type: 'quiz', kind: 'match', question: ask, pairs: pairs.map(([left, right]) => ({ left, right })) });
