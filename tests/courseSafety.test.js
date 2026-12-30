// What a course may hold, and what the player does with one that holds something unsafe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { config, ROOT } from '../config/config.js';
import { checkBlock, checkCourse } from '../services/course/courseRules.js';
import { newCourse } from '../services/course/courseService.js';
import { COURSE_STARTS } from '../services/course/courseTemplates.js';

test('every starting point and the sample course follow the rules', () => {
  for (const start of COURSE_STARTS) checkCourse(JSON.parse(JSON.stringify(newCourse('A course', start))));
  checkCourse(JSON.parse(fs.readFileSync(path.join(ROOT, 'projects', 'default', 'course.json'), 'utf8')));
});

test('older question shapes and blocks without optional parts are still accepted', () => {
  checkBlock({ id: 'q', type: 'quiz', choices: ['Yes', 'No'], answer: 0 });
  checkBlock({ id: 'q', type: 'quiz', kind: 'multi', choices: [{ id: 'a', text: 'Yes' }], answers: ['a'] });
  checkBlock({ type: 'chart', rows: [{ label: 'A', value: '' }, { label: 'B', value: 4 }] }, { needsId: false });
  checkBlock({ id: 's', type: 'scenario', scenes: [{ id: '1', choices: [{ id: '2', text: 'Go', next: '' }] }] });
});

// The cleaning of rich text uses the browser's own HTML parser, so it is tested in one.
const chrome = [
  process.env.CHROME_PATH, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
].find((file) => file && fs.existsSync(file));

function inBrowser(expression) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'rise-page-'));
  const page = path.join(folder, 'page.html');
  const code = ['blocks.js', 'blocks-content.js', 'blocks-activities.js'].map((name) => fs.readFileSync(path.join(config.runtimeDir, name), 'utf8'));
  code.push(`document.body.innerHTML = '<pre id="out">' + encodeURIComponent(JSON.stringify((${expression})(window.RLBlocks))) + '</pre>';`);
  fs.writeFileSync(path.join(folder, 'page.js'), code.join('\n'));
  fs.writeFileSync(page, '<!doctype html><meta charset="utf-8"><body><script src="page.js"></script>');
  try {
    const { stdout } = spawnSync(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${path.join(folder, 'profile')}`, '--dump-dom', `file://${page}`], { encoding: 'utf8', timeout: 15_000 });
    const found = /<pre id="out">([^<]*)<\/pre>/.exec(stdout);
    assert.ok(found, 'the page gave no answer');
    return JSON.parse(decodeURIComponent(found[1]));
  } finally {
    fs.rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

test('the player never lets code out of a course into the page', { skip: !chrome && 'needs Chrome (or CHROME_PATH)' }, () => {
  const { cleaned, tags, formatted, drawn } = inBrowser(`(RL) => {
    const unsafe = [
      '<form><input name=childNodes><img src=x onerror=alert(1)></form>',
      '<form><input name=nodeName><input name=nodeType><input name=firstChild><img src=x onerror=alert(1)></form>',
      '<p onclick=alert(1)>a</p><script>alert(1)</script><style>*{}</style><img src=x onerror=alert(1)>',
      '<meta http-equiv=refresh content="0;url=//evil.example"><iframe src=//evil.example></iframe>',
      '<svg><a href="javascript:alert(1)"><style><img src=x onerror=alert(1)></style></a></svg><a href="javascript:alert(1)">x</a>',
      '<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=alert(1)&gt;">',
      '<frameset><frame src=//evil.example></frameset>', '<p style="background:url(//evil.example);position:fixed">a</p>'
    ];
    const cleaned = unsafe.map(RL.sanitizeHtml);
    const box = document.implementation.createHTMLDocument('').createElement('div');
    const tags = cleaned.flatMap((html) => { box.innerHTML = html; return [...box.querySelectorAll('*')].map((el) => el.tagName + ' ' + el.getAttributeNames().join()); });
    const look = (block) => { box.innerHTML = RL.render(block, ''); return [...box.querySelectorAll('*')].flatMap((el) => [...el.attributes].map((a) => a.name + '=' + a.value)).join(' ') + ' images:' + box.querySelectorAll('img').length; };
    return {
      cleaned, tags,
      formatted: RL.sanitizeHtml('<p style="text-align: center"><b>Bold</b> <span style="text-decoration-line: underline">line</span> <a href="https://a.example">link</a></p>'),
      drawn: {
        marker: look({ type: 'labeled', src: 'media/a.png', markers: [{ x: '0"><img src=x onerror=alert(1)>', y: 5 }] }),
        file: look({ type: 'attachment', src: 'javascript:alert(1)' }),
        picture: RL.cssUrl('media/x");position(\\n'),
        damagedColour: RL.cover('seed', ['#5c72b7']).slice(0, 4)
      }
    };
  }`);
  assert.deepEqual(tags.filter((tag) => !/^(P|A|DIV|SPAN) (target,rel)?$/.test(tag)), [], cleaned.join('\n'));
  assert.equal(formatted, '<p style="text-align:center"><b>Bold</b> <span style="text-decoration-line:underline">line</span> <a href="https://a.example" target="_blank" rel="noopener noreferrer">link</a></p>');
  assert.match(drawn.marker, /left:0%;top:5%/);
  assert.match(drawn.marker, /images:1$/, 'only the picture itself');
  assert.doesNotMatch(drawn.file, /javascript/);
  assert.equal(drawn.picture, 'url("media/x%22%29%3bposition%28%0a")');
  assert.equal(drawn.damagedColour, '<svg');
});
