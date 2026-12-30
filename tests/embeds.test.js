// The player decides which links can be embedded; the server's security header allows the
// same sites. They are in different files, so this keeps them in step.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { config } from '../config/config.js';
import { EMBED_HOSTS } from '../middleware/security.js';

const page = { window: {} };
vm.createContext(page);
for (const file of ['blocks.js', 'blocks-content.js', 'blocks-activities.js']) {
  vm.runInContext(fs.readFileSync(`${config.runtimeDir}/${file}`, 'utf8'), page);
}
const { embedFor, embedSites } = page.window.RLBlocks;

test('the player and the server allow the same sites', () => {
  assert.deepEqual([...new Set(Array.from(embedSites, (s) => s.host))].sort(), [...EMBED_HOSTS].sort());
});

test('ordinary links become embed links', () => {
  const id = 'abc-DEF_123';
  for (const link of [`https://www.youtube.com/watch?v=${id}&t=4s`, `https://www.youtube.com/watch?list=x&v=${id}`, `https://youtu.be/${id}`, `https://youtube.com/shorts/${id}`]) {
    assert.equal(embedFor(link).src, `https://www.youtube-nocookie.com/embed/${id}`);
  }
  assert.equal(embedFor('https://vimeo.com/123456').src, 'https://player.vimeo.com/video/123456');
  assert.equal(embedFor('https://vimeo.com/123456/abcdef').src, 'https://player.vimeo.com/video/123456?h=abcdef');
  assert.equal(embedFor('https://docs.google.com/forms/d/e/1FAI-x/viewform').src, 'https://docs.google.com/forms/d/e/1FAI-x/viewform?embedded=true');
});

test('anything else is refused', () => {
  for (const link of ['https://evil.example/youtube.com/watch?v=abcdefghijk', 'javascript:alert(1)', 'http://www.youtube.com/watch?v=abcdefghijk',
    'https://www.youtube.com.evil.example/watch?v=abcdefghijk', '<iframe src="https://evil.example">', '', null]) {
    assert.equal(embedFor(link), null, String(link));
  }
});
