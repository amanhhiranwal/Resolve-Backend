// Blocks the learner reads, watches or listens to: lists, tables, quotes, galleries, audio,
// embeds, files, code, charts, comparisons, conversations, cards, diagrams and callouts.
(function (RL) {
  'use strict';
  var add = RL.add, esc = RL.esc, rich = RL.richText, variant = RL.variant, img = RL.img, media = RL.mediaUrl;

  function each(list, draw) { return (list || []).map(draw).join(''); }
  function body(html, cls) { return html ? '<div class="rl-rt' + (cls ? ' ' + cls : '') + '">' + rich(html) + '</div>' : ''; }
  function tag(name, cls, text) { return text ? '<' + name + ' class="' + cls + '">' + esc(text) + '</' + name + '>' : ''; }

  // Someone's picture, or their initials until a picture is added.
  function face(src, name) {
    if (src) return img(src, '', 'rl-face');
    var initials = String(name || '').split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase();
    return '<span class="rl-face" aria-hidden="true">' + (esc(initials) ||
      '<svg viewBox="0 0 24 24"><path d="M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0z"/></svg>') + '</span>';
  }

  // ---- Lists and tables ----------------------------------------------------
  add('list', function (b) {
    var type = b.variant === 'numbered' ? 'ol' : 'ul';
    return '<' + type + ' class="rl-list' + variant(b) + '"' + (b.variant === 'check' ? ' data-activity' : '') + '>' + each(b.items, function (it) {
      if (b.variant === 'check') return '<li><label><input type="checkbox"><div class="rl-rt">' + rich(it.html) + '</div></label></li>';
      return '<li>' + body(it.html) + '</li>';
    }) + '</' + type + '>';
  });

  add('table', function (b) {
    var rows = b.rows || [];
    if (!rows.length) return '';
    function cells(row, name) {
      return row.map(function (c, i) {
        var t = name || (b.rowHeads && i === 0 ? 'th scope="row"' : 'td');
        return '<' + t + '>' + esc(c).replace(/\n/g, '<br>') + '</' + t.split(' ')[0] + '>';
      }).join('');
    }
    var head = b.header === false ? '' : '<thead><tr>' + cells(rows[0], 'th scope="col"') + '</tr></thead>';
    return '<div class="rl-table' + variant(b) + '" tabindex="0" role="region" aria-label="' + esc(b.caption || 'Table') + '"><table>' +
      (b.caption ? '<caption>' + esc(b.caption) + '</caption>' : '') + head +
      '<tbody>' + (head ? rows.slice(1) : rows).map(function (r) { return '<tr>' + cells(r) + '</tr>'; }).join('') + '</tbody></table></div>';
  });

  // ---- Quote ---------------------------------------------------------------
  add('quote', function (b) {
    var by = b.name || b.role ? '<figcaption>' + (b.variant === 'photo' ? '' : face(b.src, b.name)) +
      '<span>' + tag('strong', 'rl-by', b.name) + tag('span', 'rl-by-role', b.role) + '</span></figcaption>' : '';
    var photo = b.variant === 'photo' ? '<div class="rl-quote-photo">' + (b.src ? img(b.src, b.name) : face('', b.name)) + '</div>' : '';
    return '<figure class="rl-quote' + variant(b) + '">' + photo + '<div><blockquote class="rl-rt">' + rich(b.html) + '</blockquote>' + by + '</div></figure>';
  });

  // ---- Pictures ------------------------------------------------------------
  add('gallery', function (b) {
    var items = (b.items || []).filter(function (it) { return it.src; });
    if (!items.length) return '';
    var pictures = items.map(function (it) {
      return '<figure>' + (b.variant ? '<button type="button" class="rl-zoom" aria-label="Enlarge ' + esc(it.alt || 'picture') + '">' + img(it.src, it.alt) + '</button>' : img(it.src, it.alt)) +
        tag('figcaption', 'rl-figcaption', it.caption) + '</figure>';
    }).join('');
    if (b.variant) return '<div class="rl-gallery' + variant(b) + '">' + pictures + '</div>';
    return '<div class="rl-carousel" data-activity><div class="rl-track" tabindex="0" role="group" aria-label="Pictures">' + pictures + '</div>' +
      stepper(items.length, 'Previous') + '</div>';
  });
  function stepper(count, back) {
    return count < 2 ? '' : '<div class="rl-stepper"><button type="button" class="rl-btn secondary" data-step="-1" disabled>' + back + '</button>' +
      '<span class="rl-count" role="status">1 of ' + count + '</span><button type="button" class="rl-btn secondary" data-step="1">Next</button></div>';
  }

  // ---- Audio ---------------------------------------------------------------
  add('audio', function (b) {
    if (!b.src && !b.html) return '';
    var player = b.src ? '<audio' + (RL.isStill() ? '' : ' src="' + media(b.src) + '"') + ' controls preload="metadata"></audio>' : '';
    if (b.variant === 'speaker') {
      return '<div class="rl-audio v-speaker">' + face(b.photo, b.name) + '<div>' + tag('strong', 'rl-by', b.name) + tag('span', 'rl-by-role', b.role) +
        body(b.html) + player + '</div></div>';
    }
    return '<div class="rl-audio">' + tag('strong', 'rl-by', b.title) + player +
      (b.html ? '<details><summary>Read the transcript</summary>' + body(b.html) + '</details>' : '') + '</div>';
  });

  // ---- Embeds --------------------------------------------------------------
  // Only these sites can be embedded, and always through their own embed address, so a
  // pasted link can never load an arbitrary page. backend/middleware/security.js lists the same
  // hosts for the preview; a test keeps the two in step.
  var SITES = [
    { name: 'YouTube', host: 'www.youtube-nocookie.com', find: /^https:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{11})/, path: '/embed/$1' },
    { name: 'Vimeo', host: 'player.vimeo.com', find: /^https:\/\/(?:www\.|player\.)?vimeo\.com\/(?:video\/)?(\d+)(?:\/(\w+))?/, path: '/video/$1?h=$2' },
    { name: 'Loom', host: 'www.loom.com', find: /^https:\/\/(?:www\.)?loom\.com\/(?:share|embed)\/([0-9a-f]{32})/, path: '/embed/$1' },
    { name: 'Tinkercad', host: 'www.tinkercad.com', find: /^https:\/\/(?:www\.)?tinkercad\.com\/(?:things|embed)\/([A-Za-z0-9]{11})/, path: '/embed/$1' },
    { name: 'Sketchfab', host: 'sketchfab.com', find: /^https:\/\/(?:www\.)?sketchfab\.com\/(?:3d-models|models)\/(?:[\w-]*-)?([0-9a-f]{32})/, path: '/models/$1/embed' },
    { name: 'Scratch', host: 'scratch.mit.edu', find: /^https:\/\/scratch\.mit\.edu\/projects\/(\d+)/, path: '/projects/$1/embed' },
    { name: 'Google Slides', host: 'docs.google.com', find: /^https:\/\/docs\.google\.com\/presentation\/d\/((?:e\/)?[\w-]+)/, path: '/presentation/d/$1/embed' },
    { name: 'Google Docs', host: 'docs.google.com', find: /^https:\/\/docs\.google\.com\/document\/d\/((?:e\/)?[\w-]+)/, path: '/document/d/$1/preview' },
    { name: 'Google Forms', host: 'docs.google.com', find: /^https:\/\/docs\.google\.com\/forms\/d\/((?:e\/)?[\w-]+)/, path: '/forms/d/$1/viewform?embedded=true' }
  ];
  RL.embedSites = SITES.map(function (s) { return { name: s.name, host: s.host }; });
  // The site and safe embed address for a pasted link, or null if it can't be embedded.
  RL.embedFor = function (url) {
    url = String(url || '').trim();
    for (var i = 0; i < SITES.length; i++) {
      var m = SITES[i].find.exec(url);
      if (m) {
        var path = SITES[i].path.replace(/\$(\d)/g, function (_, n) { return m[n] || ''; }).replace(/\?h=$/, '');
        return { name: SITES[i].name, src: 'https://' + SITES[i].host + path, page: m[0] };
      }
    }
    return null;
  };
  add('embed', function (b) {
    var found = RL.embedFor(b.url);
    if (!found) return '';
    var title = b.title || found.name;
    var frame = RL.isStill()
      ? '<div class="rl-embed-still"><strong>' + esc(title) + '</strong><span>' + esc(found.name) + ' plays here in the course</span></div>'
      : '<iframe src="' + esc(found.src) + '" title="' + esc(title) + '" loading="lazy" allowfullscreen allow="fullscreen; encrypted-media; picture-in-picture"' +
        ' referrerpolicy="strict-origin-when-cross-origin" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-forms"></iframe>';
    return '<figure class="rl-media rl-embed' + variant(b) + '"><div class="rl-embed-box">' + frame + '</div>' +
      '<p class="rl-print-only">' + esc(title) + ': <a href="' + esc(found.page) + '">' + esc(found.page) + '</a></p>' +
      tag('figcaption', 'rl-figcaption', b.caption) + '</figure>';
  });

  // ---- Files and code ------------------------------------------------------
  function fileSize(bytes) {
    return !bytes ? '' : bytes < 1048576 ? Math.max(1, Math.round(bytes / 1024)) + ' KB' : (bytes / 1048576).toFixed(1) + ' MB';
  }
  add('attachment', function (b) {
    if (!b.src) return '';
    var kind = (/\.(\w+)$/.exec(b.src) || [])[1] || 'file', name = b.name || 'File';
    return '<a class="rl-file" href="' + media(b.src) + '" download="' + esc(name) + '"><span class="rl-file-kind">' + esc(kind.toUpperCase()) + '</span>' +
      '<span class="rl-file-text"><strong>' + esc(b.title || name) + '</strong>' + tag('span', 'rl-by-role', b.note || fileSize(b.size)) + '</span>' +
      '<span class="rl-file-get">Download</span></a>';
  });

  add('code', function (b) {
    if (!b.code) return '';
    return '<figure class="rl-code' + variant(b) + '"><div class="rl-code-head"><span>' + esc(b.lang || 'Code') + '</span>' +
      '<button type="button" class="rl-copy">Copy</button></div><pre tabindex="0"><code>' + esc(b.code) + '</code></pre>' +
      tag('figcaption', 'rl-figcaption', b.caption) + '</figure>';
  });

  // ---- Charts --------------------------------------------------------------
  // Bars and axis-free labels are HTML so they stay readable on a phone. Every value is
  // written next to its mark, so nothing depends on colour or on hovering.
  var PIE_LIMIT = 4; // the palette has four colours that show on white
  function number(v) { v = parseFloat(v); return isFinite(v) ? v : 0; }
  function shown(v, unit) {
    var n = number(v).toLocaleString('en');
    return /^[£$€₹]$/.test(unit || '') ? unit + n : n + (unit === '%' ? '%' : unit ? ' ' + unit : '');
  }
  function bars(rows, unit) {
    var max = Math.max.apply(null, rows.map(function (r) { return Math.abs(number(r.value)); })) || 1;
    return '<div class="rl-bars">' + rows.map(function (r) {
      var width = Math.max(0, number(r.value)) / max * 100;
      return '<div><span class="rl-bar-name">' + esc(r.label) + '</span><span class="rl-bar"><i style="width:' + width.toFixed(1) + '%"></i><b>' + esc(shown(r.value, unit)) + '</b></span></div>';
    }).join('') + '</div>';
  }
  function line(rows, unit) {
    var values = rows.map(function (r) { return number(r.value); });
    var min = Math.min(0, Math.min.apply(null, values)), max = Math.max.apply(null, values), span = max - min || 1;
    var at = rows.map(function (r, i) { return { x: (i + 0.5) / rows.length * 100, y: 100 - (values[i] - min) / span * 100 }; });
    var peak = values.indexOf(max), dense = rows.length > 8;
    return '<div class="rl-line"><div class="rl-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">' +
      '<polyline points="' + at.map(function (p) { return p.x.toFixed(2) + ',' + p.y.toFixed(2); }).join(' ') + '"/></svg>' +
      at.map(function (p, i) {
        var labelled = !dense || i === 0 || i === rows.length - 1 || i === peak;
        return '<span class="rl-dot" style="left:' + p.x.toFixed(2) + '%;top:' + p.y.toFixed(2) + '%" title="' + esc(rows[i].label + ': ' + shown(values[i], unit)) + '">' +
          (labelled ? '<b>' + esc(shown(values[i], unit)) + '</b>' : '') + '</span>';
      }).join('') + '</div><div class="rl-line-names">' + rows.map(function (r) { return '<span>' + esc(r.label) + '</span>'; }).join('') + '</div></div>';
  }
  function pie(rows, unit) {
    var total = rows.reduce(function (sum, r) { return sum + Math.max(0, number(r.value)); }, 0) || 1, turn = 0;
    function edge(part) { // the point on the rim, `part` of the way round from the top
      var angle = part * 2 * Math.PI;
      return (50 + 50 * Math.sin(angle)).toFixed(3) + ' ' + (50 - 50 * Math.cos(angle)).toFixed(3);
    }
    var slices = rows.map(function (r, i) {
      var part = Math.max(0, number(r.value)) / total, start = turn;
      turn += part;
      if (part > 0.9999) return '<circle class="rl-slice-' + (i + 1) + '" cx="50" cy="50" r="50"/>';
      return part ? '<path class="rl-slice-' + (i + 1) + '" d="M50 50L' + edge(start) + 'A50 50 0 ' + (part > 0.5 ? 1 : 0) + ' 1 ' + edge(turn) + 'Z"/>' : '';
    }).join('');
    return '<div class="rl-pie"><svg viewBox="0 0 100 100" aria-hidden="true">' + slices + '</svg><ul>' + rows.map(function (r, i) {
      return '<li><i class="rl-key-' + (i + 1) + '"></i><span>' + esc(r.label) + '</span><b>' + esc(shown(r.value, unit)) + '</b></li>';
    }).join('') + '</ul></div>';
  }
  add('chart', function (b) {
    var rows = (b.rows || []).filter(function (r) { return r.label || r.value; });
    if (!rows.length) return '';
    var draw = b.variant === 'line' ? line : b.variant === 'pie' && rows.length <= PIE_LIMIT ? pie : bars;
    var summary = rows.map(function (r) { return r.label + ' ' + shown(r.value, b.unit); }).join(', ');
    return '<figure class="rl-chart" role="img" aria-label="' + esc((b.title ? b.title + ': ' : '') + summary) + '">' + tag('div', 'rl-block-title', b.title) +
      draw(rows, b.unit) + tag('figcaption', 'rl-figcaption', b.caption) + '</figure>';
  });

  // ---- Comparisons, conversations, cards -----------------------------------
  var TONES = { accent: 1, green: 1, red: 1, black: 1, plain: 1 };
  function tone(value) { return ' t-' + (TONES[value] ? value : 'accent'); }

  add('compare', function (b) {
    return '<div class="rl-compare' + variant(b) + '">' + each(b.cols, function (c) {
      return '<section class="rl-col' + tone(c.tone) + '"><h3>' + esc(c.title) + '</h3>' + body(c.html) + '</section>';
    }) + '</div>';
  });

  add('chat', function (b) {
    return '<div class="rl-chat' + variant(b) + '">' + each(b.messages, function (m) {
      var right = m.side === 'right';
      return '<div class="rl-msg' + (right ? ' right' : '') + '">' + (b.variant === 'qa' ? '' : face(m.src, m.name)) +
        '<div>' + (b.variant === 'qa' ? '' : tag('span', 'rl-by-role', m.name)) + body(m.html, 'rl-bubble') + '</div></div>';
    }) + '</div>';
  });

  add('cards', function (b) {
    var v = b.variant || '', people = v === 'people' || v === 'rows' || v === 'quotes';
    return '<div class="rl-grid' + variant(b) + '">' + each(b.items, function (it, i) {
      var who = '<div class="rl-who">' + (people ? face(it.src, it.title) : '') + '<div>' + tag('h3', 'rl-card-title', it.title) + tag('span', 'rl-by-role', it.sub) + '</div></div>';
      var top = v === 'numbers' ? '<span class="rl-num">' + (i + 1) + '</span>' : !v && it.src ? '<div class="rl-card-pic">' + img(it.src, it.alt) + '</div>' : '';
      return '<article>' + top + '<div>' + (v === 'quotes' ? body(it.html) + who : who + body(it.html)) + '</div></article>';
    }) + '</div>';
  });

  // ---- Diagrams ------------------------------------------------------------
  function percent(v) { return Math.min(100, Math.max(0, number(v))); }
  add('diagram', function (b) {
    var items = b.items || [];
    if (!items.length) return '';
    if (b.variant === 'plot') {
      return '<figure class="rl-plotmap">' + tag('span', 'rl-axis top', b.top) + tag('span', 'rl-axis left', b.left) +
        '<div class="rl-plot-area">' + items.map(function (it) {
          return '<span class="rl-plot-item" style="left:' + percent(it.x) + '%;top:' + (100 - percent(it.y)) + '%"><i></i>' + esc(it.title) + '</span>';
        }).join('') + '</div>' + tag('span', 'rl-axis right', b.right) + tag('span', 'rl-axis bottom', b.bottom) + '</figure>';
    }
    return '<ol class="rl-diagram' + variant(b) + '" style="--n:' + items.length + '">' + items.map(function (it, i) {
      return '<li style="--i:' + i + '"><div class="rl-shape"><strong>' + esc(it.title) + '</strong></div>' + (it.text ? '<p>' + esc(it.text) + '</p>' : '') + '</li>';
    }).join('') + '</ol>';
  });

  // ---- Callouts and lesson introductions -----------------------------------
  add('callout', function (b) {
    if (b.variant === 'progress') {
      return '<div class="rl-callout v-progress"><div class="rl-callout-top">' + tag('strong', 'rl-block-title', b.label) +
        '<b data-course-progress>50%</b></div><div class="rl-meter"><i style="width:50%"></i></div>' + body(b.html) + '</div>';
    }
    return '<aside class="rl-callout' + variant(b) + '">' + (b.variant === 'speaker' ? face(b.src, b.name) : '') +
      '<div>' + tag('strong', 'rl-callout-label', b.label) + body(b.html) + '</div></aside>';
  });

  var LEVELS = ['', 'Beginner', 'Intermediate', 'Advanced'];
  add('intro', function (b) {
    var level = LEVELS[b.level] ? '<span class="rl-level"><span aria-hidden="true">' + [1, 2, 3].map(function (n) {
      return '<i' + (n <= b.level ? ' class="on"' : '') + '></i>';
    }).join('') + '</span>' + LEVELS[b.level] + '</span>' : '';
    var time = b.minutes ? '<span>About ' + esc(b.minutes) + ' minutes</span>' : '';
    var points = (b.points || []).filter(function (p) { return p.text; });
    return '<section class="rl-intro' + variant(b) + '"><div>' + tag('h2', 'rl-intro-title', b.title) + body(b.html) +
      (level || time ? '<div class="rl-facts">' + level + time + '</div>' : '') + '</div>' +
      (points.length ? '<div class="rl-points">' + tag('h3', 'rl-block-title', b.pointsTitle) + '<ul>' + points.map(function (p) { return '<li>' + esc(p.text) + '</li>'; }).join('') + '</ul></div>' : '') +
      '</section>';
  });

  RL.each = each; RL.body = body; RL.tag = tag; RL.face = face; RL.stepper = stepper;
})(window.RLBlocks);
