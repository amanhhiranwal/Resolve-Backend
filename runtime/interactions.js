// Makes the blocks in a lesson work once they are on the page. The player calls
// RLInteractions(root, course) after drawing a lesson, where `course` offers:
//   results            question id -> { value, correct }, as answered so far
//   answered(id, r)    a question was answered
//   record(answer)     tells the LMS what the learner answered
//   openGate(id)       shows the blocks held back by a question or a "continue" button
//   go(target)         'next', or the id of a lesson
//   once               true in a quiz lesson, where each question gets one try
window.RLInteractions = function (root, course) {
  'use strict';
  function all(selector, from) { return Array.prototype.slice.call((from || root).querySelectorAll(selector)); }
  function on(selector, event, run) { all(selector).forEach(function (el) { el.addEventListener(event, function (e) { run(el, e); }); }); }

  // ---- "Continue" waits for the activities above it ------------------------
  function finished(el) {
    var activity = el.closest('[data-activity]');
    if (activity) activity.setAttribute('data-done', '');
    updateContinues();
  }
  function updateContinues() {
    all('.rl-go-btn[data-wait]').forEach(function (button) {
      var waiting = all('[data-activity]:not([data-done])').some(function (a) {
        return a.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING;
      });
      button.disabled = waiting;
      button.nextElementSibling.hidden = !waiting;
    });
  }
  // Finished once every one of `parts` has been used.
  function countParts(part, group, partSelector) {
    part.setAttribute('data-seen', '');
    if (!all(partSelector + ':not([data-seen])', group).length) finished(group);
  }
  on('.rl-go-btn', 'click', function (button) {
    button.closest('.rl-go').hidden = true;
    course.openGate(button.dataset.continue);
  });

  // ---- Showing and hiding --------------------------------------------------
  on('.rl-acc-head', 'click', function (head) {
    var open = head.parentNode.classList.toggle('open');
    head.setAttribute('aria-expanded', open);
    countParts(head, head.closest('.rl-accordion'), '.rl-acc-head');
  });
  all('.rl-tabs').forEach(function (group) {
    var heads = all('.rl-tab', group), panels = all('.rl-tabpanel', group);
    if (heads[0]) heads[0].setAttribute('data-seen', '');
    heads.forEach(function (head) {
      head.addEventListener('click', function () {
        heads.forEach(function (h) { h.classList.toggle('active', h === head); });
        panels.forEach(function (p) { p.classList.toggle('active', p.dataset.panel === head.dataset.tab); });
        countParts(head, group, '.rl-tab');
      });
    });
  });
  on('.rl-card', 'click', function (card) {
    card.classList.toggle('flipped');
    countParts(card, card.closest('.rl-cardset'), '.rl-card');
  });
  on('.rl-pin', 'click', function (pin, e) {
    e.stopPropagation();
    var open = !pin.classList.contains('open');
    all('.rl-pin').forEach(function (p) { p.classList.remove('open'); });
    pin.classList.toggle('open', open);
    countParts(pin, pin.closest('.rl-labeled'), '.rl-pin');
  });
  on('.rl-list.v-check input', 'change', function (box) {
    var list = box.closest('.rl-list');
    if (!all('input:not(:checked)', list).length) finished(list);
  });

  // ---- One at a time: processes, flashcard stacks, picture carousels -------
  function stepThrough(group, items, show) {
    var at = 0, buttons = all('[data-step]', group), count = group.querySelector('.rl-count');
    function update(next) {
      at = Math.min(items.length - 1, Math.max(0, next));
      if (count) count.textContent = (at + 1) + ' of ' + items.length;
      buttons.forEach(function (b) { b.disabled = b.dataset.step === '1' ? at === items.length - 1 : at === 0; });
      if (at === items.length - 1) finished(group);
    }
    buttons.forEach(function (b) { b.addEventListener('click', function () { update(at + +b.dataset.step); show(items, at); }); });
    return update;
  }
  function showOnly(items, at) { items.forEach(function (it, i) { it.hidden = i !== at; }); }
  all('.rl-process').forEach(function (group) { stepThrough(group, all('.rl-step', group), showOnly); });
  all('.rl-cards.v-stack').forEach(function (cards) {
    var items = all('.rl-card', cards);
    showOnly(items, 0);
    stepThrough(cards.parentNode, items, showOnly);
  });
  all('.rl-carousel').forEach(function (group) {
    var track = group.querySelector('.rl-track'), items = all('figure', track);
    var update = stepThrough(group, items, function (_, at) { track.scrollTo({ left: items[at].offsetLeft - track.offsetLeft, behavior: 'smooth' }); });
    var timer;
    track.addEventListener('scroll', function () { // also moved by swiping
      clearTimeout(timer);
      timer = setTimeout(function () { update(Math.round(track.scrollLeft / track.clientWidth)); }, 90);
    });
  });
  on('.rl-zoom', 'click', function (button) {
    var picture = button.querySelector('img'), dialog = document.createElement('dialog');
    dialog.className = 'rl-lightbox';
    dialog.innerHTML = '<button type="button" class="rl-btn secondary" autofocus>Close</button>';
    dialog.insertBefore(picture.cloneNode(), dialog.firstChild);
    dialog.addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('close', function () { dialog.remove(); });
    document.body.appendChild(dialog);
    dialog.showModal();
  });

  // ---- Copying code --------------------------------------------------------
  on('.rl-copy', 'click', function (button) {
    var code = button.closest('.rl-code').querySelector('code');
    function done() { button.textContent = 'Copied'; setTimeout(function () { button.textContent = 'Copy'; }, 1600); }
    function select() { getSelection().selectAllChildren(code); button.textContent = 'Selected'; }
    if (navigator.clipboard) navigator.clipboard.writeText(code.textContent).then(done, select); else select();
  });

  // ---- Buttons that lead somewhere -----------------------------------------
  on('[data-go]', 'click', function (button) { course.go(button.dataset.go); });

  // ---- Cards put into places, by dragging or by choosing -------------------
  // Returns what the question and sorting blocks need to know about the cards.
  function placer(box, changed) {
    var tiles = all('.rl-tile', box), bank = box.querySelector('.rl-bank'), single = box.classList.contains('one-each');
    var chosen = null, locked = false;
    shuffle(tiles).forEach(function (t) { bank.appendChild(t); });

    function choose(tile) {
      chosen = tile;
      tiles.forEach(function (t) { t.setAttribute('aria-pressed', t === tile); });
      box.classList.toggle('choosing', !!tile);
    }
    function put(tile, slot) {
      if (single && slot !== bank) all('.rl-tile', slot).forEach(function (t) { if (t !== tile) bank.appendChild(t); });
      slot.appendChild(tile);
      tile.classList.remove('wrong');
      choose(null);
      all('.rl-drop', box).forEach(function (s) { s.classList.toggle('filled', !!s.querySelector('.rl-tile')); });
      changed();
    }
    all('.rl-put', box).forEach(function (button) {
      button.addEventListener('click', function () { if (chosen && !locked) { var t = chosen; put(t, button.parentNode); t.focus(); } });
    });

    tiles.forEach(function (tile) {
      var start = null, moved = false;
      tile.addEventListener('click', function () { if (!moved && !locked) choose(chosen === tile ? null : tile); });
      tile.addEventListener('pointerdown', function (e) {
        moved = false;
        if (locked || e.button) return;
        start = { x: e.clientX, y: e.clientY };
        tile.setPointerCapture(e.pointerId);
      });
      tile.addEventListener('pointermove', function (e) {
        if (!start) return;
        var dx = e.clientX - start.x, dy = e.clientY - start.y;
        if (!moved && Math.abs(dx) + Math.abs(dy) < 6) return;
        moved = true;
        tile.classList.add('dragging');
        tile.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      });
      function drop(e) {
        if (!start) return;
        start = null;
        tile.classList.remove('dragging');
        tile.style.transform = '';
        if (!moved || e.type === 'pointercancel') return;
        var under = document.elementsFromPoint(e.clientX, e.clientY).map(function (el) {
          var slot = el.closest('.rl-slot'); // the heading of a place counts as the place
          return slot ? slot.querySelector('.rl-drop') : el.closest('.rl-bank');
        }).filter(function (s) { return s && box.contains(s); })[0];
        if (under) put(tile, under);
      }
      tile.addEventListener('pointerup', drop);
      tile.addEventListener('pointercancel', drop);
    });

    function isRight(tile) { return tile.parentNode.dataset.slot === tile.dataset.home; }
    return {
      total: tiles.length,
      ready: function () { return !bank.querySelector('.rl-tile'); },
      right: function () { return tiles.filter(isRight).length; },
      value: function () { return tiles.map(function (t) { return t.parentNode.dataset.slot + '=' + t.dataset.tile; }); },
      mark: function () {
        locked = true; choose(null);
        tiles.forEach(function (t) { t.classList.add(isRight(t) ? 'correct' : 'wrong'); });
      },
      solve: function () {
        tiles.forEach(function (t) { box.querySelector('.rl-slots [data-slot="' + CSS.escape(t.dataset.home) + '"]').appendChild(t); });
        this.mark();
      },
      again: function () { // right ones stay where they are
        locked = false;
        tiles.forEach(function (t) { var wrong = !isRight(t); t.classList.remove('correct', 'wrong'); if (wrong) put(t, bank); });
        changed();
      }
    };
  }
  function shuffle(list) {
    list = list.slice();
    for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = list[i]; list[i] = list[j]; list[j] = t; }
    return list;
  }

  all('.rl-sort').forEach(function (block) {
    var submit = block.querySelector('.rl-submit'), retry = block.querySelector('.rl-retry'), fb = block.querySelector('.fb');
    var cards = placer(block.querySelector('.rl-place'), function () { if (cards) submit.disabled = !cards.ready(); });
    submit.addEventListener('click', function () {
      var right = cards.right(), perfect = right === cards.total;
      cards.mark();
      fb.textContent = perfect ? 'Everything is in the right place.' : right + ' of ' + cards.total + ' are in the right place.';
      fb.className = 'fb ' + (perfect ? 'ok' : 'no');
      submit.hidden = true;
      retry.hidden = perfect;
      if (perfect) finished(block);
    });
    retry.addEventListener('click', function () { cards.again(); fb.className = 'fb'; fb.textContent = ''; submit.hidden = false; retry.hidden = true; });
  });

  // ---- Questions: answer, submit, then see the result ----------------------
  function plain(text) { return String(text).trim().toLowerCase().replace(/\s+/g, ' ').replace(/[’‘]/g, "'").replace(/[.!]$/, ''); }
  function same(a, b) { return a.length === b.length && a.every(function (x) { return b.indexOf(x) >= 0; }); }

  // How each kind of question is read, marked and cleared.
  var KINDS = {
    choice: function (q, answer, changed) {
      var labels = all('label', q);
      function inputs(run) { labels.forEach(function (l) { run(l.querySelector('input'), l); }); }
      q.addEventListener('change', changed);
      return {
        ready: function () { return !!q.querySelector('input:checked'); },
        value: function () { return labels.filter(function (l) { return l.querySelector('input').checked; }).map(function (l) { return l.dataset.id; }); },
        letters: function (ids) { return ids.map(function (id) { return String.fromCharCode(97 + labels.findIndex(function (l) { return l.dataset.id === id; })); }); },
        isRight: function (value) { return same(value, answer); },
        show: function (value) {
          inputs(function (input, label) {
            var id = label.dataset.id;
            input.checked = value.indexOf(id) >= 0;
            input.disabled = true;
            label.classList.toggle('correct', answer.indexOf(id) >= 0);
            label.classList.toggle('wrong', input.checked && answer.indexOf(id) < 0);
          });
        },
        clear: function () { inputs(function (input, label) { input.checked = input.disabled = false; label.classList.remove('correct', 'wrong'); }); },
        hint: 'The right answer is marked in green.'
      };
    },
    blank: function (q, answer, changed) {
      var input = q.querySelector('.rl-blank');
      input.addEventListener('input', changed);
      input.addEventListener('keydown', function (e) { if (e.key === 'Enter') q.querySelector('.rl-submit').click(); });
      return {
        ready: function () { return !!input.value.trim(); },
        value: function () { return [input.value.trim()]; },
        isRight: function (value) { return answer.map(plain).indexOf(plain(value[0])) >= 0; },
        show: function (value, right) { input.value = value[0]; input.disabled = true; input.classList.add(right ? 'correct' : 'wrong'); },
        clear: function () { input.value = ''; input.disabled = false; input.classList.remove('correct', 'wrong'); input.focus(); },
        hint: 'The answer is “' + (answer[0] || '') + '”.'
      };
    },
    match: function (q, answer, changed) {
      var cards = placer(q.querySelector('.rl-place'), changed);
      return {
        ready: cards.ready, value: cards.value, isRight: function () { return cards.right() === cards.total; },
        show: function (_, right) { if (right) cards.solve(); else cards.mark(); }, clear: cards.again,
        hint: 'The pairs marked in red don’t belong together.'
      };
    }
  };

  all('[data-quiz]').forEach(function (q) {
    var id = q.dataset.quiz, kind = q.dataset.kind, answer = JSON.parse(q.dataset.answer);
    var submit = q.querySelector('.rl-submit'), retry = q.querySelector('.rl-retry'), fb = q.querySelector('.fb');
    var control = null;
    control = (KINDS[kind] || KINDS.choice)(q, answer, function () { if (control) submit.disabled = !control.ready(); });

    function show(result) {
      control.show(result.value, result.correct);
      fb.textContent = result.correct ? (q.dataset.right || 'Correct') : (q.dataset.wrong ? q.dataset.wrong : 'Not quite. ' + control.hint);
      fb.className = 'fb ' + (result.correct ? 'ok' : 'no');
      submit.hidden = true;
      retry.hidden = result.correct || !!course.once;
    }
    var before = course.results[id];
    if (before) show(before.value ? before : { value: answer, correct: true }); // resumed: only right answers are kept
    submit.addEventListener('click', function () {
      if (!control.ready()) return;
      var value = control.value(), correct = control.isRight(value);
      show({ value: value, correct: correct });
      course.record({
        id: id, question: q.querySelector('.q').textContent, correct: correct,
        type: kind === 'blank' ? 'fill-in' : kind === 'match' ? 'matching' : 'choice',
        response: control.letters ? control.letters(value) : value
      });
      course.answered(id, { value: value, correct: correct });
    });
    retry.addEventListener('click', function () {
      control.clear();
      fb.textContent = ''; fb.className = 'fb';
      submit.hidden = false; submit.disabled = !control.ready(); retry.hidden = true;
    });
  });

  // ---- Scenarios -----------------------------------------------------------
  all('.rl-scenario').forEach(function (block) {
    var scenes = all('.rl-scene', block), end = block.querySelector('.rl-scene-end');
    function show(scene) {
      scenes.forEach(function (s) {
        s.hidden = s !== scene;
        s.querySelector('.rl-reply').innerHTML = '';
        all('.rl-choices button', s).forEach(function (b) { b.disabled = false; b.classList.remove('chosen'); });
      });
      end.hidden = scene !== end;
      if (scene === end) finished(block);
      else if (!scene.querySelector('.rl-choices button')) addNext(scene, scene.querySelector('.rl-reply'), '');
    }
    function sceneAfter(scene, next) {
      if (next === 'end') return end;
      return scenes.filter(function (s) { return s.dataset.scene === next; })[0] || scenes[scenes.indexOf(scene) + 1] || end;
    }
    scenes.forEach(function (scene) {
      var reply = scene.querySelector('.rl-reply'), buttons = all('.rl-choices button', scene);
      buttons.forEach(function (button) {
        button.addEventListener('click', function () {
          var again = button.dataset.next === 'again';
          buttons.forEach(function (b) { b.disabled = !again || b === button; b.classList.toggle('chosen', b === button); });
          reply.innerHTML = '';
          if (button.dataset.reply) reply.appendChild(document.createElement('p')).textContent = button.dataset.reply;
          else if (again) reply.appendChild(document.createElement('p')).textContent = 'Try another answer.';
          if (!again) addNext(scene, reply, button.dataset.next);
        });
      });
    });
    function addNext(scene, reply, next) {
      var button = reply.appendChild(document.createElement('button'));
      button.type = 'button'; button.className = 'rl-btn'; button.textContent = 'Continue';
      button.addEventListener('click', function () { show(sceneAfter(scene, next)); });
    }
    block.querySelector('[data-restart]').addEventListener('click', function () { show(scenes[0]); });
    if (scenes[0]) show(scenes[0]);
  });

  // ---- Surveys -------------------------------------------------------------
  on('[data-survey]', 'submit', function (form, e) {
    e.preventDefault();
    var fb = form.querySelector('.fb'), asks = all('fieldset', form);
    var answers = asks.map(function (f) { var picked = f.querySelector('input:checked, textarea'); return picked ? picked.value.trim() : ''; });
    if (answers.indexOf('') >= 0) {
      fb.className = 'fb no'; fb.textContent = 'Answer every question first.';
      asks[answers.indexOf('')].querySelector('input, textarea').focus();
      return;
    }
    asks.forEach(function (f, i) {
      course.record({
        id: form.dataset.survey + '-' + (i + 1), question: f.querySelector('legend').textContent,
        type: f.dataset.ask === 'scale' ? 'likert' : 'fill-in', response: [answers[i]]
      });
      f.disabled = true;
    });
    form.querySelector('.rl-quiz-foot').hidden = true;
    form.querySelector('.rl-thanks').hidden = false;
    finished(form);
  });

  updateContinues();
};
