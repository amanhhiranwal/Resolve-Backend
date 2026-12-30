// rise-lite tracking driver — original implementation of LMS communication.
// Auto-detects the runtime, in priority order:
//   SCORM 2004 (window.API_1484_11) → SCORM 1.2 (window.API) → xAPI (launch params) → standalone.
// The same file ships in every export; the host only injects the API matching its manifest,
// so one driver serves both SCORM versions.
// Exposes window.RLTracking with a stable interface the player calls.
(function () {
  'use strict';

  // ---- API discovery --------------------------------------------------
  // Standard algorithm: walk up the window/opener chain looking for the named object.
  function findAPI(win, prop) {
    var tries = 0;
    while (win && tries < 500) {
      // A page on another website may not be looked into, and trying is an error. No LMS there.
      try { if (win[prop]) return win[prop]; } catch (e) { return null; }
      if (win.parent && win.parent !== win) { win = win.parent; tries++; continue; }
      break;
    }
    return null;
  }
  function locate(prop) {
    var api = findAPI(window, prop);
    if (!api && window.opener) api = findAPI(window.opener, prop);
    return api;
  }

  // ---- time formatters ------------------------------------------------
  function iso8601(ms) { // SCORM 2004 cmi.session_time → ISO-8601 duration
    var s = Math.floor(ms / 1000), h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); s -= m * 60;
    return 'PT' + h + 'H' + m + 'M' + s + 'S';
  }
  function cmiTime(ms) { // SCORM 1.2 cmi.core.session_time → HHHH:MM:SS
    var s = Math.floor(ms / 1000), h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); s -= m * 60;
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(h) + ':' + p(m) + ':' + p(s);
  }
  function course() { return window.__COURSE__ || {}; }
  function clean(text) { return String(text).replace(/\s+/g, ' ').trim(); }

  // What the player calls on every driver:
  //   init, finish                       start and end the session
  //   getLocation / setLocation          which lesson is open
  //   getState / setState                what's done so far, as a short text
  //   setProgress(0..1), setScore(0..100), complete(score)
  //   record({ id, type, question, response: [..], correct })   one answer; `correct` is
  //     left out for surveys. type: choice, fill-in, matching or likert.

  // ---- SCORM 1.2 ------------------------------------------------------
  function Scorm12Driver(api) {
    var ready = false, start = Date.now(), done = false;
    return {
      getState: function () { return ready ? api.LMSGetValue('cmi.suspend_data') : ''; },
      setState: function (text) {
        if (!ready || text.length > 4096) return; // SCORM 1.2 keeps no more than this
        api.LMSSetValue('cmi.suspend_data', text); api.LMSCommit('');
      },
      record: function (a) { // answers are optional in SCORM 1.2: an LMS without them ignores this
        if (!ready) return;
        var at = 'cmi.interactions.' + (parseInt(api.LMSGetValue('cmi.interactions._count'), 10) || 0) + '.';
        api.LMSSetValue(at + 'id', a.id);
        api.LMSSetValue(at + 'type', a.type === 'matching' ? 'fill-in' : a.type);
        api.LMSSetValue(at + 'student_response', clean(a.response.join(',')).slice(0, 255));
        if (a.correct !== undefined) api.LMSSetValue(at + 'result', a.correct ? 'correct' : 'wrong');
        api.LMSCommit('');
      },
      init: function () {
        ready = String(api.LMSInitialize('')) === 'true'; // some LMSs answer true, not 'true'
        if (ready) {
          var st = api.LMSGetValue('cmi.core.lesson_status');
          if (st === 'not attempted' || st === 'unknown' || st === '')
            api.LMSSetValue('cmi.core.lesson_status', 'incomplete');
          api.LMSCommit('');
        }
        return ready;
      },
      getLocation: function () { return ready ? api.LMSGetValue('cmi.core.lesson_location') : ''; },
      setLocation: function (loc) { if (ready) { api.LMSSetValue('cmi.core.lesson_location', loc); api.LMSCommit(''); } },
      setProgress: function () { /* no standard progress measure in 1.2 */ },
      setScore: function (pct) {
        if (!ready) return;
        api.LMSSetValue('cmi.core.score.raw', String(pct));
        api.LMSSetValue('cmi.core.score.min', '0');
        api.LMSSetValue('cmi.core.score.max', '100');
        api.LMSCommit('');
      },
      complete: function (pct) {
        if (!ready) return;
        var c = course();
        // lesson_status is one field: use passed/failed when there's a passing score, else completed.
        var status = (c.passingScore != null) ? (pct >= c.passingScore ? 'passed' : 'failed') : 'completed';
        api.LMSSetValue('cmi.core.lesson_status', status);
        api.LMSCommit('');
        done = true;
      },
      finish: function () {
        if (!ready) return;
        api.LMSSetValue('cmi.core.session_time', cmiTime(Date.now() - start));
        api.LMSSetValue('cmi.core.exit', done ? '' : 'suspend'); // unfinished: keep their place
        api.LMSCommit('');
        api.LMSFinish('');
        ready = false;
      }
    };
  }

  // ---- SCORM 2004 (3rd/4th Edition) -----------------------------------
  function Scorm2004Driver(api) {
    var ready = false, start = Date.now(), done = false;
    var set = function (k, v) { return String(api.SetValue(k, String(v))) === 'true'; };
    var get = function (k) { return api.GetValue(k); };
    return {
      getState: function () { return ready ? get('cmi.suspend_data') : ''; },
      setState: function (text) { if (ready) { set('cmi.suspend_data', text); api.Commit(''); } },
      record: function (a) {
        if (!ready) return;
        var at = 'cmi.interactions.' + (parseInt(get('cmi.interactions._count'), 10) || 0) + '.';
        set(at + 'id', a.id);
        set(at + 'type', a.type === 'fill-in' ? 'long-fill-in' : a.type === 'matching' ? 'other' : a.type);
        set(at + 'learner_response', clean(a.response.join(a.type === 'choice' ? '[,]' : ', ')).slice(0, 4000));
        if (a.correct !== undefined) set(at + 'result', a.correct ? 'correct' : 'incorrect');
        set(at + 'description', clean(a.question).slice(0, 250));
        api.Commit('');
      },
      init: function () {
        ready = String(api.Initialize('')) === 'true';
        if (ready) {
          var cs = get('cmi.completion_status');
          if (cs === 'unknown' || cs === '' || cs === 'not attempted')
            set('cmi.completion_status', 'incomplete');
          api.Commit('');
        }
        return ready;
      },
      getLocation: function () { return ready ? get('cmi.location') : ''; },
      setLocation: function (loc) { if (ready) { set('cmi.location', loc); api.Commit(''); } },
      setProgress: function (ratio) {
        if (!ready) return;
        set('cmi.progress_measure', Math.max(0, Math.min(1, ratio)).toFixed(3));
        api.Commit('');
      },
      setScore: function (pct) {
        if (!ready) return;
        set('cmi.score.scaled', (pct / 100).toFixed(4)); // -1..1
        set('cmi.score.raw', pct);
        set('cmi.score.min', 0);
        set('cmi.score.max', 100);
        api.Commit('');
      },
      complete: function (pct) {
        if (!ready) return;
        var c = course();
        set('cmi.completion_status', 'completed');
        if (c.passingScore != null)
          set('cmi.success_status', pct >= c.passingScore ? 'passed' : 'failed');
        api.Commit('');
        done = true;
      },
      finish: function () {
        if (!ready) return;
        set('cmi.session_time', iso8601(Date.now() - start));
        set('cmi.exit', done ? 'normal' : 'suspend'); // unfinished: keep their place
        api.Commit('');
        api.Terminate('');
        ready = false;
      }
    };
  }

  // ---- xAPI (Tin Can) -------------------------------------------------
  function getParam(name) {
    var m = new RegExp('[?&]' + name + '=([^&]*)').exec(window.location.search);
    return m ? decodeURIComponent(m[1].replace(/\+/g, ' ')) : null;
  }
  function locateXAPI() {
    var endpoint = getParam('endpoint');
    if (!endpoint) return null;
    var actor = getParam('actor');
    try { actor = actor ? JSON.parse(actor) : { name: ['Learner'], mbox: ['mailto:learner@example.com'] }; }
    catch (e) { actor = { name: ['Learner'], mbox: ['mailto:learner@example.com'] }; }
    return { endpoint: endpoint.replace(/\/?$/, '/'), auth: getParam('auth'), actor: actor, registration: getParam('registration') };
  }
  function XapiDriver(cfg) {
    function verb(id, name) { return { id: 'http://adlnet.gov/expapi/verbs/' + id, display: { 'en-US': name } }; }
    function object() {
      var c = course();
      return {
        id: c.activityId || (window.location.origin + window.location.pathname),
        definition: { name: { 'en-US': c.title || 'Course' }, type: 'http://adlnet.gov/expapi/activities/course' }
      };
    }
    function send(statement) {
      statement.actor = cfg.actor;
      statement.object = statement.object || object();
      statement.timestamp = new Date().toISOString();
      try {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', cfg.endpoint + 'statements', true);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.setRequestHeader('X-Experience-API-Version', '1.0.3');
        if (cfg.auth) xhr.setRequestHeader('Authorization', cfg.auth);
        xhr.send(JSON.stringify(statement));
      } catch (e) { /* best-effort; never block the learner */ }
    }
    return {
      init: function () { send({ verb: verb('launched', 'launched') }); return true; },
      getLocation: function () { return ''; },
      setLocation: function () {},
      getState: browserState.get, setState: browserState.set,
      record: function (a) {
        var result = { response: clean(a.response.join('[,]')) };
        if (a.correct !== undefined) result.success = a.correct;
        send({
          verb: verb('answered', 'answered'), result: result,
          object: { id: object().id + '#' + a.id, definition: {
            name: { 'en-US': clean(a.question) || 'Question' }, type: 'http://adlnet.gov/expapi/activities/cmi.interaction',
            interactionType: a.type === 'fill-in' ? 'long-fill-in' : a.type === 'matching' ? 'other' : a.type
          } }
        });
      },
      setProgress: function (ratio) {
        send({ verb: verb('progressed', 'progressed'), result: { extensions: { 'https://w3id.org/xapi/cmi5/result/extensions/progress': Math.round(ratio * 100) } } });
      },
      setScore: function (pct) {
        send({ verb: verb('scored', 'scored'), result: { score: { scaled: pct / 100, raw: pct, min: 0, max: 100 } } });
      },
      complete: function (pct) {
        send({ verb: verb('completed', 'completed'), result: { completion: true, score: { scaled: pct / 100, raw: pct, min: 0, max: 100 } } });
      },
      finish: function () { /* xAPI has no teardown */ }
    };
  }

  // Without an LMS to hold it, progress is kept in the learner's own browser. The preview
  // has no activityId, so it always starts fresh.
  var browserState = {
    key: function () { return course().activityId ? 'rise-lite:' + course().activityId : ''; },
    get: function () { try { return (browserState.key() && localStorage.getItem(browserState.key())) || ''; } catch (e) { return ''; } },
    set: function (text) { try { if (browserState.key()) localStorage.setItem(browserState.key(), text); } catch (e) { /* storage is off */ } }
  };

  // ---- select driver --------------------------------------------------
  var api2004 = locate('API_1484_11');
  if (api2004) { window.RLTracking = Scorm2004Driver(api2004); window.RLTracking.mode = 'scorm2004'; return; }
  var api12 = locate('API');
  if (api12) { window.RLTracking = Scorm12Driver(api12); window.RLTracking.mode = 'scorm12'; return; }
  var xapi = locateXAPI();
  if (xapi) { window.RLTracking = XapiDriver(xapi); window.RLTracking.mode = 'xapi'; return; }

  // Standalone: no host detected. All no-ops so the course still plays.
  window.RLTracking = {
    mode: 'standalone',
    init: function () { return false; },
    getLocation: function () { return ''; },
    getState: browserState.get, setState: browserState.set, record: function () {},
    setLocation: function () {}, setProgress: function () {},
    setScore: function () {}, complete: function () {}, finish: function () {}
  };
})();
