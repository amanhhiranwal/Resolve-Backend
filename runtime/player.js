// The course player. Reads window.__COURSE__ (the course as data), draws the cover, the
// outline and one lesson at a time, keeps score, and reports to the LMS through
// window.RLTracking. Blocks are drawn by RLBlocks and made to work by RLInteractions.
(function () {
  'use strict';
  var course = window.__COURSE__;
  var MEDIA_BASE = window.__MEDIA_BASE__ || '';
  var app = document.getElementById('app');
  if (!course) { app.textContent = 'No course data.'; return; }

  var RL = window.RLBlocks, tracking = window.RLTracking, esc = RL.esc;
  var lessons = course.lessons;
  var SEQUENTIAL = course.navigation === 'sequential';
  var GATE = course.gateContent !== false; // blocks below a question stay hidden until it's right

  // ---- Theme ---------------------------------------------------------------
  var html = document.documentElement;
  RL.setBase(MEDIA_BASE);
  RL.theme(html, course.accent);
  var pageVars = RL.surfaceVars(RL.brand(course.canvasBg) || '#ffffff');
  var pageStyle = Object.keys(pageVars).map(function (k) { return k + ':' + pageVars[k]; }).join(';');
  if (course.canvasBgImage) {
    html.style.setProperty('--rl-bg-image', RL.cssUrl(course.canvasBgImage));
    html.classList.add('rl-has-bg');
  }
  if (course.headFont === 'text') html.style.setProperty('--rl-head', 'var(--rl-text)');

  // ---- Where the learner is ------------------------------------------------
  var state = {
    current: 0,
    maxReached: 0,         // furthest lesson unlocked, when lessons open in order
    visited: {},           // lesson index -> true
    results: {},           // question id -> { value, correct }
    opened: {},            // "continue" button id -> true
    draws: {},             // quiz lesson index -> the ids of the questions this learner got
    at: {},                // quiz lesson index -> which of those is showing
    dir: 0                 // 1 forward, -1 back: which way the page slides
  };
  tracking.init();
  restore();

  // Only what's needed to carry on is kept, because SCORM 1.2 allows 4,096 characters.
  function save() {
    var right = Object.keys(state.results).filter(function (id) { return state.results[id].correct; });
    tracking.setState(JSON.stringify({ v: Object.keys(state.visited).map(Number), r: right, o: Object.keys(state.opened), d: state.draws, a: state.at }));
  }
  function restore() {
    var kept = {};
    try { kept = JSON.parse(tracking.getState() || '{}') || {}; } catch (e) { /* not ours: start fresh */ }
    (kept.v || []).forEach(function (i) { if (lessons[i]) state.visited[i] = true; });
    (kept.r || []).forEach(function (id) { state.results[id] = { correct: true }; });
    (kept.o || []).forEach(function (id) { state.opened[id] = true; });
    state.draws = kept.d || {}; state.at = kept.a || {};
    var place = parseInt(tracking.getLocation(), 10);
    var visited = Object.keys(state.visited).map(Number);
    if (!lessons[place]) place = visited.length ? Math.max.apply(null, visited) : 0;
    state.current = place;
    state.maxReached = Math.max.apply(null, visited.concat(place));
  }

  // ---- Questions and score -------------------------------------------------
  function isQuiz(lesson) { return lesson.kind === 'quiz'; }
  function questionsIn(lesson) { return (lesson.blocks || []).filter(function (b) { return b.type === 'quiz'; }); }
  function isRight(id) { return !!(state.results[id] && state.results[id].correct); }
  // How many of a quiz lesson's questions each learner gets.
  function drawSize(lesson) { var all = questionsIn(lesson).length; return lesson.draw > 0 ? Math.min(lesson.draw, all) : all; }
  function drawQuestions(i) {
    var pool = questionsIn(lessons[i]).map(function (b) { return b.id; });
    if (lessons[i].draw > 0 || lessons[i].shuffle) {
      for (var n = pool.length - 1; n > 0; n--) { var j = Math.floor(Math.random() * (n + 1)), t = pool[n]; pool[n] = pool[j]; pool[j] = t; }
    }
    state.draws[i] = pool.slice(0, drawSize(lessons[i]));
    state.at[i] = 0;
  }
  function lessonScore(i) {
    var lesson = lessons[i], ids = isQuiz(lesson) ? state.draws[i] || [] : questionsIn(lesson).map(function (b) { return b.id; });
    return { right: ids.filter(isRight).length, total: isQuiz(lesson) ? drawSize(lesson) : ids.length };
  }
  function courseScore() {
    var sum = { right: 0, total: 0 };
    lessons.forEach(function (_, i) { var s = lessonScore(i); sum.right += s.right; sum.total += s.total; });
    sum.percent = sum.total ? Math.round(sum.right / sum.total * 100) : 100;
    return sum;
  }
  function passMark() { var mark = parseFloat(course.passingScore); return isFinite(mark) ? mark : 80; }
  function lessonPassed(i) {
    var s = lessonScore(i);
    if (!s.total) return true;
    return isQuiz(lessons[i]) ? s.right / s.total * 100 >= passMark() : s.right === s.total;
  }
  // With "Lock lessons until quizzes are passed", the way forward stays shut until then.
  function isBlocked() { return !!course.requireQuiz && SEQUENTIAL && !lessonPassed(state.current); }

  // A lesson is done once it has been opened; a quiz lesson, once every question is answered.
  function isDone(i) {
    return !!state.visited[i] && (!isQuiz(lessons[i]) || !drawSize(lessons[i]) || state.at[i] >= drawSize(lessons[i]));
  }
  // Progress counts required lessons only; if every lesson is optional, all of them count.
  function progressPercent() {
    var counted = lessons.map(function (_, i) { return i; }).filter(function (i) { return !lessons[i].optional; });
    if (!counted.length) counted = lessons.map(function (_, i) { return i; });
    return Math.round(counted.filter(isDone).length / counted.length * 100);
  }

  // ---- Pieces of the page --------------------------------------------------
  function lessonName(i) { return lessons[i].title || ('Lesson ' + (i + 1)); }
  var TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4 8-9"/></svg>';
  var LOCK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 11h10v8H7zM9 11V8a3 3 0 016 0v3"/></svg>';

  function outline(currentIndex) {
    return '<ol class="rl-lessons">' + lessons.map(function (l, i) {
      var locked = SEQUENTIAL && i > state.maxReached, here = i === currentIndex;
      var done = isDone(i) && !here;
      return (l.section ? '<li class="rl-section">' + esc(l.section) + '</li>' : '') +
        '<li><button type="button" class="' + (here ? 'active' : '') + (done ? ' done' : '') + '"' +
        (here ? ' aria-current="page"' : '') + (locked ? ' disabled' : ' data-goto="' + i + '"') + '>' +
        '<span class="rl-lname">' + esc(lessonName(i)) + (l.optional ? '<small>Optional</small>' : '') + '</span>' +
        '<span class="rl-mark">' + (locked ? LOCK : done ? TICK : '') + '</span></button></li>';
    }).join('') + '</ol>';
  }

  // The cover's picture: the author's own, or a drawing made from the course's name.
  function coverArt() {
    return '<div class="rl-cover-art">' + (course.coverImage ? RL.img(course.coverImage) : RL.cover(course.coverSeed || course.title, course.accent)) + '</div>';
  }
  function coverPage(inner, below, extraClass) {
    var layout = /^(full|top)$/.test(course.coverLayout || '') ? ' c-' + course.coverLayout : '';
    return '<main class="rl-cover' + layout + (extraClass || '') + '"><div class="rl-cover-top"><div class="rl-cover-text">' + inner + '</div>' + coverArt() + '</div>' + (below || '') + '</main>';
  }
  function showCover() {
    app.className = 'rl-is-cover';
    app.innerHTML = coverPage('<h1>' + esc(course.title) + '</h1>' +
      (course.author ? '<p class="rl-author">By ' + esc(course.author) + '</p>' : '') +
      (course.description ? '<p>' + esc(course.description) + '</p>' : '') +
      '<button type="button" class="rl-btn rl-start">' + (Object.keys(state.visited).length ? 'Resume course' : 'Start course') + '</button>',
      lessons.length > 1 ? '<div class="rl-cover-list">' + outline(-1) + '</div>' : '');
    app.querySelector('.rl-start').addEventListener('click', function () { open(state.current, 0); });
    wireOutline();
    window.scrollTo(0, 0);
  }

  function lessonHeader(i) {
    var lesson = lessons[i], look = lesson.headerImage ? ' h-picture' : course.lessonHeader === 'filled' ? ' h-filled' : '';
    return '<header class="rl-lesson-head' + look + '"' + (lesson.headerImage ? ' style="--rl-head-image:' + esc(RL.cssUrl(lesson.headerImage)) + '"' : '') + '>' +
      '<h1 class="rl-lesson-title">' + esc(lessonName(i)) + '</h1>' +
      (lesson.subtitle ? '<p class="rl-lesson-sub">' + esc(lesson.subtitle) + '</p>' : '') + '</header>';
  }
  function draw(block) { return RL.render(block, MEDIA_BASE); }

  // A lesson's blocks. Everything below a question, or a "continue" button, sits inside a
  // gate that opens when it's answered or pressed, so a lesson is revealed bit by bit.
  function lessonBlocks(lesson) {
    var out = '', gates = 0;
    (lesson.blocks || []).forEach(function (b) {
      out += draw(b);
      if (b.type === 'continue' || (GATE && b.type === 'quiz')) {
        out += '<div class="rl-gate' + (isOpen(b.id) ? ' open' : '') + '" data-gate="' + esc(b.id) + '">';
        gates++;
      }
    });
    return out + new Array(gates + 1).join('</div>');
  }
  function isOpen(id) { return !!state.opened[id] || isRight(id); }

  // A quiz lesson: one question at a time, then the result.
  function quizLesson(i) {
    var ids = state.draws[i], at = state.at[i];
    if (!ids.length) return '<p>This quiz has no questions yet.</p>';
    if (at < ids.length) {
      var block = questionsIn(lessons[i]).filter(function (b) { return b.id === ids[at]; })[0];
      return '<div class="rl-quiz-page"><p class="rl-count">Question ' + (at + 1) + ' of ' + ids.length + '</p><div class="rl-meter"><i style="width:' + (at / ids.length * 100) + '%"></i></div>' +
        draw(block) + '<button type="button" class="rl-btn rl-next-question"' + (state.results[ids[at]] ? '' : ' hidden') + '>' + (at === ids.length - 1 ? 'See your result' : 'Next question') + '</button></div>';
    }
    var s = lessonScore(i), percent = Math.round(s.right / s.total * 100), passed = percent >= passMark();
    return '<div class="rl-result"><strong>' + percent + '%</strong><p>You got ' + s.right + ' of ' + s.total + ' right. ' +
      (course.passingScore == null ? '' : passed ? 'You passed.' : 'You need ' + passMark() + '% to pass.') + '</p>' +
      (s.right < s.total ? '<button type="button" class="rl-btn secondary rl-retake">Take the quiz again</button>' : '') + '</div>';
  }

  // ---- Showing a lesson ----------------------------------------------------
  function open(i, dir) {
    state.dir = dir;
    state.current = Math.min(lessons.length - 1, Math.max(0, i));
    state.maxReached = Math.max(state.maxReached, state.current);
    state.visited[state.current] = true;
    var known = questionsIn(lessons[state.current]).map(function (b) { return b.id; }), drawn = state.draws[state.current];
    if (isQuiz(lessons[state.current]) && !(drawn && drawn.every(function (id) { return known.indexOf(id) >= 0; }))) drawQuestions(state.current);
    showLesson();
    tracking.setLocation(String(state.current));
    tracking.setProgress(progressPercent() / 100);
    save();
  }

  function showLesson() {
    var i = state.current, lesson = lessons[i], last = i === lessons.length - 1, percent = progressPercent();
    var single = lessons.length === 1; // one lesson needs no outline
    var closed = single || course.sidebar === 'closed';
    var nav = single ? '' : '<nav class="rl-nav" aria-label="Course outline"><div class="rl-nav-head">' +
      '<button type="button" class="rl-home">' + esc(course.title) + '</button><div class="rl-progress">' + percent + '% complete</div>' +
      '<div class="rl-progbar"><i data-to="' + percent + '"></i></div></div>' + outline(i) + '</nav>';
    var footer = '<div class="rl-footer"><span class="rl-gate-hint">' +
      (isQuiz(lesson) ? 'Score ' + passMark() + '% or more to continue.' : 'Answer every question correctly to continue.') + '</span>' +
      '<button type="button" class="rl-continue">' + (last ? 'Finish course' : 'Continue to ' + esc(lessonName(i + 1))) + '</button></div>';

    app.className = closed ? 'rl-nav-toggled rl-nav-closed' : '';
    app.innerHTML = nav + '<main class="rl-main ' + (state.dir > 0 ? 'rl-enter-next' : state.dir < 0 ? 'rl-enter-prev' : '') + '" style="' + pageStyle + '">' +
      (single ? '' : '<button type="button" class="rl-menu" aria-label="Show or hide the course outline"><i></i><i></i><i></i></button>') +
      (i > 0 ? '<button type="button" class="rl-prev">Back to ' + esc(lessonName(i - 1)) + '</button>' : '') +
      '<div class="rl-content">' + lessonHeader(i) + (isQuiz(lesson) ? quizLesson(i) : lessonBlocks(lesson)) + '</div>' + footer + '</main>' +
      '<div class="rl-vprog" title="' + percent + '% complete"><i data-to="' + percent + '"></i></div>';

    wireOutline();
    wireLesson(i, last);
    window.scrollTo(0, 0);
    requestAnimationFrame(function () { // after drawing, so the bars grow into place
      var across = app.querySelector('.rl-progbar i'), down = app.querySelector('.rl-vprog i');
      if (across) across.style.width = percent + '%';
      if (down) down.style.height = percent + '%';
    });
  }

  function wireOutline() {
    app.querySelectorAll('[data-goto]').forEach(function (button) {
      button.addEventListener('click', function () { var to = +button.dataset.goto; open(to, Math.sign(to - state.current)); });
    });
  }
  function click(selector, run) { var el = app.querySelector(selector); if (el) el.addEventListener('click', run); }

  function wireLesson(i, last) {
    var quiz = isQuiz(lessons[i]);
    click('.rl-home', showCover);
    click('.rl-menu', function () { app.classList.toggle('rl-nav-toggled'); });
    click('.rl-prev', function () { open(i - 1, -1); });
    click('.rl-continue', function () { goNext(last); });
    click('.rl-next-question', function () {
      state.at[i]++; state.dir = 1; showLesson();
      tracking.setProgress(progressPercent() / 100);
      save();
    });
    click('.rl-retake', function () {
      state.draws[i].forEach(function (id) { delete state.results[id]; });
      drawQuestions(i); state.dir = 0; showLesson(); save();
    });
    app.querySelectorAll('[data-course-progress]').forEach(function (el) {
      el.textContent = progressPercent() + '%';
      el.closest('.rl-callout').querySelector('.rl-meter i').style.width = progressPercent() + '%';
    });
    updateFooter();

    window.RLInteractions(app.querySelector('.rl-content'), {
      results: state.results,
      once: quiz,
      answered: function (id, result) {
        state.results[id] = result;
        tracking.setScore(courseScore().percent);
        updateFooter();
        if (result.correct) openGate(id);
        var next = app.querySelector('.rl-next-question');
        if (next) { next.hidden = false; next.focus(); }
        save();
      },
      record: function (answer) { tracking.record(answer); },
      openGate: function (id) { state.opened[id] = true; openGate(id); save(); },
      go: function (target) {
        if (target === 'next') return goNext(last);
        var to = lessons.findIndex(function (l) { return l.id === target; });
        if (to >= 0 && !(SEQUENTIAL && to > state.maxReached)) open(to, Math.sign(to - i));
      }
    });
    app.querySelectorAll('[data-continue]').forEach(function (b) { if (state.opened[b.dataset.continue]) b.closest('.rl-go').hidden = true; });
  }
  function openGate(id) {
    app.querySelectorAll('.rl-gate').forEach(function (g) { if (g.dataset.gate === id) g.classList.add('open'); });
  }
  function updateFooter() {
    var blocked = isBlocked();
    app.querySelector('.rl-continue').disabled = blocked;
    app.querySelector('.rl-gate-hint').hidden = !blocked;
  }
  function goNext(last) {
    if (isBlocked()) return;
    if (last) finish(); else open(state.current + 1, 1);
  }

  function finish() {
    var score = courseScore();
    save();
    tracking.setScore(score.percent);
    tracking.complete(score.percent);
    tracking.finish();
    app.className = 'rl-is-cover';
    app.innerHTML = coverPage('<h1>Course complete</h1><p>You finished ' + esc(course.title) + '.' +
      (score.total ? ' Your score is <strong>' + score.percent + '%</strong>.' : '') + '</p>' +
      '<button type="button" class="rl-btn rl-start">Review the course</button>', '', ' rl-done');
    click('.rl-start', function () { open(0, 0); });
    window.scrollTo(0, 0);
  }

  // ---- On paper: the whole course, everything opened ------------------------
  function printCourse() {
    html.classList.add('rl-print');
    app.className = 'rl-is-cover';
    app.innerHTML = coverPage('<h1>' + esc(course.title) + '</h1>' + (course.author ? '<p class="rl-author">By ' + esc(course.author) + '</p>' : '') +
      (course.description ? '<p>' + esc(course.description) + '</p>' : '')) + lessons.map(function (lesson, i) {
      return '<section class="rl-content">' + lessonHeader(i) + (lesson.blocks || []).map(draw).join('') + '</section>';
    }).join('');
    app.querySelectorAll('img').forEach(function (picture) { picture.loading = 'eager'; });
    app.querySelectorAll('details').forEach(function (d) { d.open = true; });
    var waits = Array.prototype.map.call(app.querySelectorAll('img'), function (p) { return p.decode().catch(function () {}); });
    Promise.all(waits.concat(document.fonts.ready)).then(function () { window.print(); });
  }

  if (window.__PRINT__) return printCourse();
  window.addEventListener('pagehide', function () { tracking.finish(); });
  showCover();
})();
