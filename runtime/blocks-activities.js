// Blocks the learner does something with: questions, step-by-step processes, scenarios,
// sorting, surveys, buttons and "continue". This file only draws them; interactions.js
// makes them work. `data-activity` marks what a "continue" button can wait for.
(function (RL) {
  'use strict';
  var add = RL.add, esc = RL.esc, variant = RL.variant, img = RL.img;
  var each = RL.each, body = RL.body, tag = RL.tag, face = RL.face;

  // ---- Questions -----------------------------------------------------------
  function choicesOf(b) { // older courses stored plain strings
    return (b.choices || []).map(function (c, i) { return typeof c === 'string' ? { id: String(i), text: c } : c; });
  }
  // The right answer, as a list: choice ids, accepted spellings, or pair ids.
  RL.answersOf = function (b) {
    if (b.kind === 'multi') return b.answers || [];
    if (b.kind === 'blank') return (b.accept || []).map(function (a) { return a.text; }).filter(Boolean);
    if (b.kind === 'match') return (b.pairs || []).map(function (p) { return p.id; });
    var choices = choicesOf(b);
    return [typeof b.answer === 'number' ? (choices[b.answer] || {}).id : b.answer];
  };
  // Cards to put in places: one per place (matching), or any number (sorting).
  function placer(tiles, slots, single) {
    return '<p class="rl-hint">Drag each card to its place, or choose a card and then a place.</p>' +
      '<div class="rl-place' + (single ? ' one-each' : '') + '"><div class="rl-bank" data-slot="">' + tiles.map(function (t) {
        return '<button type="button" class="rl-tile" data-tile="' + esc(t.id) + '" data-home="' + esc(t.home) + '" aria-pressed="false">' + esc(t.text) + '</button>';
      }).join('') + '</div><div class="rl-slots">' + slots.map(function (s) {
        return '<div class="rl-slot"><h4>' + esc(s.name) + '</h4><div class="rl-drop" data-slot="' + esc(s.id) + '">' +
          '<button type="button" class="rl-put" aria-label="Place in ' + esc(s.name) + '">Place here</button></div></div>';
      }).join('') + '</div></div>';
  }

  add('quiz', function (b) {
    var kind = b.kind || 'single', input = '';
    if (kind === 'blank') {
      input = '<input type="text" class="rl-blank" aria-label="Your answer" placeholder="Type your answer" autocomplete="off" autocapitalize="off" spellcheck="false">';
    } else if (kind === 'match') {
      var pairs = b.pairs || [];
      input = placer(pairs.map(function (p) { return { id: p.id, home: p.id, text: p.right }; }), pairs.map(function (p) { return { id: p.id, name: p.left }; }), true);
    } else {
      input = (kind === 'multi' ? '<p class="rl-hint">Choose all that apply.</p>' : '') + '<div class="rl-opts">' + choicesOf(b).map(function (c) {
        return '<label data-id="' + esc(c.id) + '"><input type="' + (kind === 'multi' ? 'checkbox' : 'radio') + '" name="' + esc(b.id) + '"><span>' + esc(c.text) + '</span></label>';
      }).join('') + '</div>';
    }
    return '<div class="rl-quiz k-' + esc(kind) + variant(b) + '" data-quiz="' + esc(b.id) + '" data-kind="' + esc(kind) + '" data-answer="' + esc(JSON.stringify(RL.answersOf(b))) + '"' +
      ' data-right="' + esc(b.rightText) + '" data-wrong="' + esc(b.wrongText) + '">' +
      (b.src ? '<div class="rl-quiz-pic">' + img(b.src, b.alt) + '</div>' : '') +
      '<div class="q">' + esc(b.question) + '</div>' + input +
      '<div class="rl-quiz-foot"><button type="button" class="rl-btn rl-submit" disabled>Submit</button>' +
      '<div class="fb" role="status"></div><button type="button" class="rl-btn secondary rl-retry" hidden>Try again</button></div></div>';
  });

  add('sorting', function (b) {
    var groups = (b.groups || []).map(function (g) { return { id: g.id, name: g.name }; });
    var tiles = (b.items || []).filter(function (it) { return it.text; }).map(function (it) { return { id: it.id, home: it.group, text: it.text }; });
    return '<div class="rl-sort" data-activity>' + tag('div', 'rl-block-title', b.title) + placer(tiles, groups) +
      '<div class="rl-quiz-foot"><button type="button" class="rl-btn rl-submit" disabled>Check</button><div class="fb" role="status"></div>' +
      '<button type="button" class="rl-btn secondary rl-retry" hidden>Try again</button></div></div>';
  });

  // ---- Process: one step at a time -----------------------------------------
  add('process', function (b) {
    var steps = b.steps || [];
    return '<div class="rl-process' + variant(b) + '" data-activity>' + each(steps, function (st, i) {
      return '<section class="rl-step"' + (i ? ' hidden' : '') + '>' + (st.src ? '<div class="rl-step-pic">' + img(st.src, st.alt) + '</div>' : '') +
        '<div><span class="rl-step-n">Step ' + (i + 1) + '</span>' + tag('h3', 'rl-block-title', st.title) + body(st.body) + '</div></section>';
    }) + RL.stepper(steps.length, 'Back') + '</div>';
  });

  // ---- Scenario: a conversation that depends on the learner's choices ------
  add('scenario', function (b) {
    return '<div class="rl-scenario" data-activity>' + tag('div', 'rl-block-title', b.title) + each(b.scenes, function (sc, i) {
      return '<section class="rl-scene" data-scene="' + esc(sc.id) + '"' + (i ? ' hidden' : '') + '>' +
        '<div class="rl-scene-say">' + face(sc.src, sc.name) + '<div>' + tag('span', 'rl-by-role', sc.name) + body(sc.html, 'rl-bubble') + '</div></div>' +
        '<div class="rl-choices">' + each(sc.choices, function (c) {
          return '<button type="button" data-next="' + esc(c.next) + '" data-reply="' + esc(c.reply) + '">' + esc(c.text) + '</button>';
        }) + '</div><div class="rl-reply" role="status"></div></section>';
    }) + '<section class="rl-scene-end" hidden><div class="rl-rt">' + (RL.richText(b.ending) || '<p>That’s the end of this scenario.</p>') + '</div>' +
      '<button type="button" class="rl-btn secondary" data-restart>Play it again</button></section></div>';
  });

  // ---- Survey and reflection -----------------------------------------------
  add('survey', function (b) {
    var name = esc(b.id);
    return '<form class="rl-survey' + variant(b) + '" data-survey="' + name + '" data-activity>' + tag('div', 'rl-block-title', b.title) + each(b.questions, function (q, i) {
      var id = name + '-' + i, answer;
      if (q.kind === 'scale') {
        answer = '<div class="rl-scale">' + [1, 2, 3, 4, 5].map(function (n) {
          return '<label><input type="radio" name="' + id + '" value="' + n + '"><span>' + n + '</span></label>';
        }).join('') + '</div><div class="rl-scale-ends"><span>' + esc(q.low || 'Not at all') + '</span><span>' + esc(q.high || 'Very much') + '</span></div>';
      } else if (q.kind === 'choice') {
        answer = each(q.options, function (o) { return '<label class="rl-pick"><input type="radio" name="' + id + '" value="' + esc(o.text) + '"><span>' + esc(o.text) + '</span></label>'; });
      } else {
        answer = '<textarea name="' + id + '" rows="4" aria-label="' + esc(q.text) + '" placeholder="Write your answer"></textarea>';
      }
      return '<fieldset data-ask="' + esc(q.kind || 'text') + '"><legend>' + esc(q.text) + '</legend>' + answer + '</fieldset>';
    }) + '<div class="rl-quiz-foot"><button type="submit" class="rl-btn">' + esc(b.button || 'Send') + '</button><div class="fb" role="status"></div></div>' +
      '<div class="rl-thanks rl-rt" hidden>' + (RL.richText(b.thanks) || '<p>Thank you.</p>') + '</div></form>';
  });

  // ---- Buttons -------------------------------------------------------------
  add('buttons', function (b) {
    return '<div class="rl-buttons' + variant(b) + '">' + each(b.items, function (it) {
      var label = esc(it.label || 'Open'), url = /^(https?:|mailto:)/i.test(it.url || '') ? it.url : '';
      var button = it.go === 'link'
        ? '<a class="rl-btn" ' + (url ? 'href="' + esc(url) + '" target="_blank" rel="noopener noreferrer"' : 'aria-disabled="true"') + '>' + label + '</a>'
        : '<button type="button" class="rl-btn" data-go="' + (it.go === 'lesson' ? esc(it.lesson) : 'next') + '">' + label + '</button>';
      return '<div class="rl-button-row">' + (b.variant === 'stack' && it.text ? '<p>' + esc(it.text) + '</p>' : '') + button + '</div>';
    }) + '</div>';
  });

  // Hides everything below it in the lesson until it is pressed.
  add('continue', function (b) {
    return '<div class="rl-go"><button type="button" class="rl-go-btn" data-continue="' + esc(b.id) + '"' + (b.wait ? ' data-wait' : '') + '>' + esc(b.label || 'Continue') + '</button>' +
      '<span class="rl-hint" hidden>Finish the activities above to continue.</span></div>';
  });
})(window.RLBlocks);
