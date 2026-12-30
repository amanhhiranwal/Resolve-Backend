// rise-lite block renderers: one block of course data in, an HTML string out.
// Shared by the player (preview + every export) and by the editor, so the canvas and the
// block library always show what the learner will get.
//
// This file holds the shared parts (colours, safe rich text, cover art) and the basic
// blocks. blocks-content.js and blocks-activities.js add the rest with RLBlocks.add().
window.RLBlocks = (function () {
  'use strict';
  var base = '';
  var still = false;      // true in the editor: nothing plays, loads or can be pressed
  var renderers = Object.create(null); // block type -> function (block) returning HTML
  function add(type, draw) { renderers[type] = draw; }

  function setBase(address) { base = address || ''; } // where media files are served from

  // Style variants become a class suffix; anything unexpected is ignored.
  function variant(b) { return /^[a-z][a-z-]*$/.test(b.variant || '') ? ' v-' + b.variant : ''; }
  // Media is always a file of the course, so an address of any other kind ("javascript:",
  // another website) becomes empty. data: is only used by the editor's sample previews.
  function mediaPath(src) {
    src = String(src || '');
    return /^[^a-z0-9]|:/i.test(src) ? '' : base + src;
  }
  function mediaUrl(src) { return /^data:(image|audio)\//.test(src) ? esc(src) : esc(mediaPath(src)); }
  // The same for use in CSS, where brackets, quotes and new lines could end the address early.
  function cssUrl(src) {
    return 'url("' + mediaPath(src).replace(/[^\w./-]/g, function (c) {
      var code = c.charCodeAt(0);
      return code < 128 ? '%' + (code < 16 ? '0' : '') + code.toString(16) : c;
    }) + '")';
  }
  function img(src, alt, cls) {
    return src ? '<img' + (cls ? ' class="' + cls + '"' : '') + ' src="' + mediaUrl(src) + '" alt="' + esc(alt || '') + '" loading="lazy">' : '';
  }

  // ---- Brand colours -------------------------------------------------------
  // Everything is drawn in these five. brand() maps any other stored colour (courses
  // made before the palette existed) to the closest one by hue, without editing the course.
  var WHITE = '#ffffff', BLACK = '#000000', BLUE = '#5c72b7', GREEN = '#9acd6b', RED = '#f04236';
  function isHex(v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v); }
  function brand(hex) {
    if (!isHex(hex)) return '';
    hex = hex.toLowerCase();
    if ([WHITE, BLACK, BLUE, GREEN, RED].indexOf(hex) >= 0) return hex;
    var c = [1, 3, 5].map(function (i) { return parseInt(hex.substr(i, 2), 16) / 255; });
    var max = Math.max(c[0], c[1], c[2]), min = Math.min(c[0], c[1], c[2]), d = max - min;
    if (min > 0.72) return WHITE;
    if (max < 0.3 || d < 0.08) return max > 0.6 ? WHITE : BLACK;
    var h = max === c[0] ? ((c[1] - c[2]) / d + 6) % 6 : max === c[1] ? (c[2] - c[0]) / d + 2 : (c[0] - c[1]) / d + 4;
    h *= 60;
    return h < 45 || h >= 320 ? RED : h < 170 ? GREEN : BLUE;
  }
  // Text colour with the most contrast: white on blue and black, black on the rest.
  function inkFor(hex) { hex = brand(hex); return hex === BLUE || hex === BLACK ? WHITE : BLACK; }
  // The accent, plus a version of it that stays legible as small text on white.
  var accent = BLUE;
  function accentVars(c) {
    return { '--rl-accent': c, '--rl-accent-ink': inkFor(c), '--rl-accent-text': c === BLUE ? BLUE : BLACK };
  }
  function theme(el, hex) {
    accent = brand(hex) || BLUE;
    if (accent === WHITE) accent = BLACK;
    var v = accentVars(accent);
    for (var k in v) el.style.setProperty(k, v[k]);
  }
  // Variables for content sitting on a coloured surface. If the surface is the accent
  // colour itself, the accent flips to the text colour so markers don't disappear.
  function surfaceVars(bg) {
    var ink = inkFor(bg), onWhite = bg === WHITE;
    var v = { '--rl-surface': bg, '--rl-ink': ink,
      '--rl-line': ink === WHITE ? 'rgb(255 255 255 / .4)' : 'rgb(0 0 0 / .16)',
      '--rl-soft': ink === WHITE ? WHITE : onWhite ? 'rgb(0 0 0 / .66)' : BLACK };
    if (!onWhite) v['--rl-accent-text'] = ink;
    if (bg === accent) { v['--rl-accent'] = ink; v['--rl-accent-ink'] = bg; }
    return v;
  }

  // ---- Course covers -------------------------------------------------------
  // Structures built from perforated construction beams, like a robotics kit. Points sit
  // on a grid and every beam is a whole number of holes long (3-4-5 triangles), so the
  // joints line up exactly as real parts would. [x1, y1, x2, y2, colour index]; wheels
  // are [x, y, radius].
  var BUILDS = [
    { b: [[1, 8, 9, 8, 0], [9, 8, 17, 8, 0], [1, 8, 5, 5, 1], [5, 5, 9, 8, 2], [9, 8, 13, 5, 1], [13, 5, 17, 8, 2], [5, 5, 13, 5, 3]] },
    { b: [[4, 9, 12, 9, 0], [7, 9, 7, 1, 1], [7, 1, 15, 1, 2], [7, 4, 11, 1, 3], [15, 1, 15, 5, 0], [4, 9, 7, 5, 3]] },
    { b: [[2, 7, 16, 7, 0], [5, 7, 8, 3, 1], [8, 3, 12, 3, 2], [12, 3, 15, 7, 1]], w: [[5, 7, 1.7], [13, 7, 1.7]] },
    { b: [[5, 9, 13, 9, 0], [5, 9, 5, 5, 1], [13, 9, 13, 5, 1], [5, 5, 13, 5, 3], [5, 5, 9, 2, 2], [9, 2, 13, 5, 2]] },
    { b: [[6, 9, 9, 5, 0], [12, 9, 9, 5, 0], [9, 5, 13, 2, 1], [9, 5, 5, 2, 2], [9, 5, 9, 0, 3]] },
    { b: [[1, 7, 5, 4, 1], [1, 4, 5, 7, 2], [5, 4, 9, 7, 2], [5, 7, 9, 4, 1], [9, 4, 13, 7, 1], [9, 7, 13, 4, 2], [13, 4, 17, 7, 2], [13, 7, 17, 4, 1]] }
  ];
  function cover(seed, hex) {
    var bg = brand(hex) || BLUE, n = 0, U = 36, i;
    seed = String(seed || '');
    for (i = 0; i < seed.length; i++) n = (n * 31 + seed.charCodeAt(i)) >>> 0;
    var parts = [WHITE, GREEN, RED, BLACK, BLUE].filter(function (c) { return c !== bg; });
    var build = BUILDS[n % BUILDS.length], shift = (n >>> 5) % 4;
    var joints = {}, svg = '';
    (build.w || []).forEach(function (w) {
      svg += '<circle cx="' + w[0] * U + '" cy="' + w[1] * U + '" r="' + w[2] * U + '" fill="' + (bg === BLACK ? WHITE : BLACK) + '"/>' +
        '<circle cx="' + w[0] * U + '" cy="' + w[1] * U + '" r="' + w[2] * U * 0.55 + '" fill="' + bg + '"/>';
    });
    build.b.forEach(function (b) {
      var c = parts[(b[4] + shift) % 4], dx = b[2] - b[0], dy = b[3] - b[1], len = Math.round(Math.sqrt(dx * dx + dy * dy));
      svg += '<path d="M' + b[0] * U + ' ' + b[1] * U + 'L' + b[2] * U + ' ' + b[3] * U + '" stroke="' + c + '" stroke-width="26" stroke-linecap="round"/>';
      for (var k = 0; k <= len; k++) {
        var x = b[0] + dx * k / len, y = b[1] + dy * k / len, id = x + ',' + y;
        joints[id] = (joints[id] || 0) + 1;
        svg += '<circle cx="' + x * U + '" cy="' + y * U + '" r="6" fill="' + bg + '"/>';
      }
    });
    for (var p in joints) if (joints[p] > 1) {
      var q = p.split(',');
      svg += '<circle cx="' + q[0] * U + '" cy="' + q[1] * U + '" r="8" fill="' + BLACK + '"/><circle cx="' + q[0] * U + '" cy="' + q[1] * U + '" r="3" fill="' + WHITE + '"/>';
    }
    return '<svg viewBox="0 0 648 364" preserveAspectRatio="xMidYMid slice" aria-hidden="true" style="background:' + bg + '">' + svg + '</svg>';
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]; }); }
  function paragraphs(text) {
    return String(text || '').split(/\n{2,}/).map(function (p) {
      return '<p>' + esc(p).replace(/\n/g, '<br>') + '</p>';
    }).join('');
  }

  // Render rich-text body: sanitised HTML if it looks like markup, else legacy
  // plain-text paragraphs (keeps older plain-text blocks working).
  function richText(html) {
    if (!html) return '';
    return /<[a-z][\s\S]*>/i.test(html) ? sanitizeHtml(html) : paragraphs(html);
  }

  // Strict allowlist sanitiser. Exported packages run this HTML inside the LMS, so it is
  // never cleaned in place: a new, empty tree is filled with safe tags, safe style props,
  // safe link targets and text. Whatever isn't copied is gone.
  var OK_TAG = { P: 1, BR: 1, B: 1, STRONG: 1, I: 1, EM: 1, U: 1, S: 1, STRIKE: 1, A: 1, UL: 1, OL: 1, LI: 1, SPAN: 1, H3: 1, H4: 1, BLOCKQUOTE: 1, DIV: 1 };
  var OK_STYLE = { color: 1, 'background-color': 1, 'font-size': 1, 'text-align': 1, 'font-weight': 1, 'font-style': 1, 'text-decoration': 1, 'text-decoration-line': 1 };
  // Asks the browser itself. A <form> lets the fields inside it stand in for its own
  // properties, so `form.childNodes` can be an <input> named "childNodes".
  function nodeProperty(node, name) { return Object.getOwnPropertyDescriptor(Node.prototype, name).get.call(node); }
  function safeStyle(css) {
    return css.split(';').map(function (d) {
      var c = d.indexOf(':'), prop = d.slice(0, c).trim().toLowerCase(), val = d.slice(c + 1).trim();
      return c > 0 && OK_STYLE[prop] === 1 && !/url\(|expression|javascript:/i.test(val) ? prop + ':' + val : '';
    }).filter(Boolean).join(';');
  }
  function sanitizeHtml(html) {
    var from = new DOMParser().parseFromString('<div>' + html + '</div>', 'text/html').body;
    var clean = document.implementation.createHTMLDocument('').createElement('div');
    (function copy(source, target) {
      Array.prototype.forEach.call(nodeProperty(source, 'childNodes'), function (n) {
        var type = nodeProperty(n, 'nodeType'), name = nodeProperty(n, 'nodeName');
        if (type === 3) { target.appendChild(target.ownerDocument.createTextNode(nodeProperty(n, 'nodeValue'))); return; }
        if (type !== 1 || /^(script|style)$/i.test(name)) return;
        if (OK_TAG[name] !== 1) { copy(n, target); return; } // keeps the text of a tag that isn't allowed
        var el = target.ownerDocument.createElement(name), style = safeStyle(n.style.cssText);
        if (style) el.setAttribute('style', style);
        if (name === 'A') {
          var href = (n.getAttribute('href') || '').trim();
          if (/^(https?:|mailto:|\/|#)/i.test(href)) el.setAttribute('href', href);
          el.setAttribute('target', '_blank'); el.setAttribute('rel', 'noopener noreferrer');
        }
        target.appendChild(el);
        copy(n, el);
      });
    })(nodeProperty(from, 'firstChild') || from, clean);
    return clean.innerHTML;
  }

  add('heading', function (b) {
    var lvl = Math.min(3, Math.max(1, b.level || 2));
    return '<h' + lvl + ' class="rl-heading' + variant(b) + '">' + esc(b.text) + '</h' + lvl + '>';
  });
  add('text', function (b) { return '<div class="rl-rt rl-text' + variant(b) + '">' + richText(b.html) + '</div>'; });
  add('image', function (b) { return renderMedia(b, img(b.src, b.alt)); });
  add('video', function (b) {
    if (!b.src) return renderMedia(b, '');
    return renderMedia(b, '<video src="' + mediaUrl(b.src) + '" controls preload="metadata"' + (b.poster ? ' poster="' + mediaUrl(b.poster) + '"' : '') + '>' +
      (b.captions ? '<track kind="captions" label="Captions" src="' + mediaUrl(b.captions) + '" default>' : '') + '</video>');
  });
  add('divider', function (b) {
    if (b.variant === 'spacer') return '<div class="rl-spacer" aria-hidden="true"></div>';
    if (b.variant === 'number') return '<div class="rl-numdiv"><span>' + esc(b.label || '1') + '</span></div>';
    return '<hr class="rl-divider' + variant(b) + '">';
  });

  // Image / video. The side and overlay layouts pair the media with a text body,
  // and still show that text if the author hasn't uploaded the media yet.
  function renderMedia(b, media) {
    var v = b.variant || '';
    var hasText = v === 'side' || v === 'side-right' || v === 'overlay';
    if (!media && !(hasText && b.html)) return '';
    var cap = media && b.caption ? '<figcaption class="rl-figcaption">' + esc(b.caption) + '</figcaption>' : '';
    if (hasText && !media) return '<div class="rl-rt">' + richText(b.html) + '</div>';
    var text = hasText && b.html ? '<div class="rl-media-text rl-rt">' + richText(b.html) + '</div>' : '';
    if (v === 'overlay') return '<figure class="rl-media v-overlay"><div class="rl-media-box">' + media + text + '</div>' + cap + '</figure>';
    return '<figure class="rl-media' + variant(b) + '"><div class="rl-media-box">' + media + cap + '</div>' + text + '</figure>';
  }

  add('timeline', function (b) {
    var items = (b.steps || []).map(function (st, i) {
      return '<li class="rl-tl-step"><div class="rl-tl-marker">' + (i + 1) + '</div>' +
        '<div class="rl-tl-content"><div class="rl-tl-title">' + esc(st.title) + '</div>' +
        '<div class="rl-rt">' + richText(st.body) + '</div></div></li>';
    }).join('');
    return '<ol class="rl-timeline' + variant(b) + '">' + items + '</ol>';
  });

  add('tabs', function (b) {
    var tabs = b.tabs || [];
    var heads = tabs.map(function (t, i) {
      return '<button class="rl-tab' + (i === 0 ? ' active' : '') + '" data-tab="' + i + '">' + esc(t.label) + '</button>';
    }).join('');
    var panels = tabs.map(function (t, i) {
      return '<div class="rl-tabpanel rl-rt' + (i === 0 ? ' active' : '') + '" data-panel="' + i + '" data-label="' + esc(t.label) + '">' + richText(t.body) + '</div>';
    }).join('');
    return '<div class="rl-tabs' + variant(b) + '" data-activity><div class="rl-tabbar">' + heads + '</div>' + panels + '</div>';
  });

  add('accordion', function (b) {
    var items = (b.items || []).map(function (it) {
      return '<div class="rl-acc-item">' +
        '<button class="rl-acc-head">' + '<span>' + esc(it.title) + '</span><span class="rl-acc-ic" aria-hidden="true"></span></button>' +
        '<div class="rl-acc-body"><div class="rl-acc-inner"><div class="rl-acc-pad rl-rt">' + richText(it.body) + '</div></div></div></div>';
    }).join('');
    return '<div class="rl-accordion' + variant(b) + '" data-activity>' + items + '</div>';
  });

  function cardFace(cls, src, text) {
    var img = src ? '<img class="rl-card-img" src="' + mediaUrl(src) + '" alt="">' : '';
    var txt = text ? '<span>' + esc(text) + '</span>' : '';
    return '<div class="rl-card-face ' + cls + '">' + img + txt + '</div>';
  }
  add('flashcards', function (b) {
    var cards = (b.cards || []).map(function (c) {
      return '<button class="rl-card" type="button"><div class="rl-card-inner">' +
        cardFace('rl-front', c.frontSrc, c.front) +
        cardFace('rl-back', c.backSrc, c.back) +
        '</div></button>';
    }).join('');
    // A stack shows one card at a time, with buttons to move through it.
    var steps = b.variant === 'stack' ? '<div class="rl-stepper"><button type="button" class="rl-btn secondary" data-step="-1" disabled>Back</button>' +
      '<span class="rl-count" role="status">1 of ' + (b.cards || []).length + '</span><button type="button" class="rl-btn secondary" data-step="1">Next</button></div>' : '';
    return '<div class="rl-cardset" data-activity><div class="rl-cards' + variant(b) + '">' + cards + '</div>' + steps + '</div>';
  });

  add('labeled', function (b) {
    if (!b.src) return '';
    function place(v) { return Math.min(100, Math.max(0, parseFloat(v) || 0)); }
    var pins = (b.markers || []).map(function (m, i) {
      return '<button class="rl-pin" type="button" style="left:' + place(m.x) + '%;top:' + place(m.y) + '%" aria-label="' + esc(m.title || ('Hotspot ' + (i + 1))) + '"><span class="rl-pin-n">' + (i + 1) + '</span>' +
        '<span class="rl-pin-pop"><strong>' + esc(m.title) + '</strong>' +
        (m.body ? '<span>' + esc(m.body) + '</span>' : '') + '</span></button>';
    }).join('');
    var printed = '<ol class="rl-pin-list">' + (b.markers || []).map(function (m) {
      return '<li><strong>' + esc(m.title) + '</strong> ' + esc(m.body) + '</li>';
    }).join('') + '</ol>'; // shown only on paper, where markers can't be opened
    return '<div class="rl-labeled' + variant(b) + '" data-activity><img src="' + mediaUrl(b.src) + '" alt="' + esc(b.alt || '') + '">' + pins + '</div>' + printed;
  });

  // Public entry. A block with its own background or spacing becomes a full-width band.
  // `options.still` draws a version that doesn't load other websites (used by the editor).
  function render(b, mediaBase, options) {
    setBase(mediaBase);
    still = !!(options && options.still);
    var draw = renderers[b.type], html = draw ? draw(b) : '';
    var picture = b.bgImage ? cssUrl(b.bgImage) : '';
    var bg = brand(b.bg) || (picture ? BLACK : ''), pad = b.pad === 'small' || b.pad === 'large' ? ' pad-' + b.pad : '';
    if (!html || !(bg || pad)) return html;
    var v = bg ? surfaceVars(bg) : {}, css = '';
    if (picture) v['--rl-band-image'] = picture;
    for (var k in v) css += k + ':' + v[k] + ';';
    return '<section class="rl-band' + pad + (bg ? '' : ' no-fill') + (picture ? ' has-picture' : '') + '" style="' + esc(css) + '">' + html + '</section>';
  }

  return {
    render: render, add: add, brand: brand, inkFor: inkFor, theme: theme, surfaceVars: surfaceVars, cover: cover,
    esc: esc, richText: richText, variant: variant, sanitizeHtml: sanitizeHtml, mediaUrl: mediaUrl, cssUrl: cssUrl, img: img, setBase: setBase,
    isStill: function () { return still; }
  };
})();
