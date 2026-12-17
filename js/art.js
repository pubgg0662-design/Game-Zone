/* GAMEZONE artwork: inline SVG icons, cabinet marquees, memory glyphs and flags.
   Everything is local; no external asset requests. */
(function (root) {
  'use strict';
  var GZ = (root.GZ = root.GZ || {});

  var ICONS = {
    play: '<path d="M8 5.4v13.2L19.4 12z" fill="currentColor" stroke="none"/>',
    pause: '<path d="M9 5.5v13M15 5.5v13"/>',
    restart: '<path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3.2 4.4v4.2h4.2"/>',
    home: '<path d="M4 10.6 12 4l8 6.6V20h-5.6v-5.4H9.6V20H4z"/>',
    arrowRight: '<path d="M4.5 12h14M13 6.5l5.5 5.5L13 17.5"/>',
    arrowLeft: '<path d="M19.5 12h-14M11 6.5 5.5 12 11 17.5"/>',
    check: '<path d="M4.5 12.8 9.4 17.7 19.5 6.6"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    volume: '<path d="M4.5 9.5h3.2L12.5 5.8v12.4L7.7 14.5H4.5z"/><path d="M16.2 9.2a4 4 0 0 1 0 5.6"/><path d="M18.7 6.8a7.5 7.5 0 0 1 0 10.4"/>',
    volumeOff: '<path d="M4.5 9.5h3.2L12.5 5.8v12.4L7.7 14.5H4.5z"/><path d="M16.5 9.8l4.2 4.2M20.7 9.8l-4.2 4.2"/>',
    clock: '<circle cx="12" cy="12" r="8.3"/><path d="M12 7.4V12l3.2 2"/>',
    trophy: '<path d="M7.5 4.5h9v3.6a4.5 4.5 0 0 1-9 0z"/><path d="M7.5 6.2H4.8v1.4a3 3 0 0 0 2.9 3M16.5 6.2h2.7v1.4a3 3 0 0 1-2.9 3"/><path d="M12 12.6v3.2M8.6 20.2h6.8l-.7-2.6H9.3z"/>',
    info: '<circle cx="12" cy="12" r="8.4"/><path d="M12 11v5.2M12 7.9v.1"/>',
    bolt: '<path d="M13.4 3 6.2 13.2h4.6L9.8 21l7.2-10.2h-4.6z"/>',
    target: '<circle cx="12" cy="12" r="7.8"/><circle cx="12" cy="12" r="3.2"/><path d="M12 2.4v2.6M12 19v2.6M2.4 12h2.6M19 12h2.6"/>',
    cards: '<rect x="4" y="6.4" width="9.6" height="13" rx="1.6"/><path d="M9.4 4.2h8.4a2 2 0 0 1 2 2v10.4"/>',
    brain: '<path d="M9.3 4.2C6.9 4.4 5.4 6.1 5.4 8.2c-1.6.6-2.4 2-2.4 3.6 0 1.5.7 2.7 2 3.4-.2 2.3 1.3 4.1 3.7 4.3 1.1.1 2-.3 2.6-1.1V5.2c-.6-.6-1.2-1-2-1zM14.7 4.2c2.4.2 3.9 1.9 3.9 4 1.6.6 2.4 2 2.4 3.6 0 1.5-.7 2.7-2 3.4.2 2.3-1.3 4.1-3.7 4.3-1.1.1-2-.3-2.6-1.1V5.2c.6-.6 1.2-1 2-1z"/>',
    flag: '<path d="M6 20.5V4.2"/><path d="M6 5.2h11.4l-2.2 3.6 2.2 3.6H6z"/>',
    dice: '<rect x="4.4" y="4.4" width="15.2" height="15.2" rx="2.4"/><circle cx="9" cy="9" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="15" r="1.1" fill="currentColor" stroke="none"/><circle cx="15" cy="9" r="1.1" fill="currentColor" stroke="none"/><circle cx="9" cy="15" r="1.1" fill="currentColor" stroke="none"/>',
    spark: '<path d="M12 3.2l1.9 5.4 5.4 1.9-5.4 1.9L12 17.8l-1.9-5.4L4.7 10.5l5.4-1.9z"/><path d="M18.4 16.6l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8z" stroke-width="1.2"/>',
    users: '<circle cx="9" cy="9" r="3.1"/><path d="M3.4 19.2c0-3.1 2.5-5.2 5.6-5.2s5.6 2.1 5.6 5.2"/><path d="M16 6.2a3 3 0 0 1 0 5.7M17.4 14.4c2 .6 3.4 2.4 3.4 4.8"/>',
    trash: '<path d="M4.6 7.2h14.8M9.4 7.2V4.8h5.2v2.4M6.6 7.2l1 12.2h8.8l1-12.2"/><path d="M10.4 10.6v5.6M13.6 10.6v5.6"/>'
  };

  function icon(name, cls) {
    var body = ICONS[name] || '';
    return (
      '<svg class="ico ' + (cls || '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      body + '</svg>'
    );
  }

  var MARKS = {
    memory: '<rect x="4.5" y="6.5" width="8.6" height="11.6" rx="1.4"/><path d="M9.5 4.4h7.4a2.4 2.4 0 0 1 2.4 2.4v9"/>',
    reflex: '<path d="M13.5 3.4 7 12.4h4.3L10.4 20.6 17.2 11h-4.4z" fill="currentColor" stroke="none"/>',
    brain: '<path d="M12 20.2V6.6"/><path d="M12 8.4c-1.8 0-3.2-1.4-3.2-3.1M12 12.2c-2.4 0-4.3-1.9-4.3-4.2M12 16c-3 0-5.4-2.4-5.4-5.4"/><path d="M12 10.4c1.6 0 2.9-1.3 2.9-2.9M12 14.4c2.2 0 4-1.8 4-4M12 18.2c2.8 0 5-2.2 5-5"/>',
    flag: '<path d="M6.4 20.4V4"/><path d="M6.4 5h10.2l-2 3.2 2 3.2H6.4z" fill="currentColor" stroke="none"/>'
  };

  function gameMark(id) {
    return (
      '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" ' +
      'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' +
      (MARKS[id] || '') + '</svg>'
    );
  }

  /* Large cabinet-marquee illustrations. Colours come from the design tokens. */
  var ART = {
    memory:
      '<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' +
      '<rect width="320" height="180" fill="var(--game-soft)"/>' +
      '<circle cx="264" cy="34" r="46" fill="var(--game)" opacity=".16"/>' +
      '<circle cx="46" cy="150" r="30" fill="var(--game)" opacity=".12"/>' +
      '<g stroke="var(--ink)" stroke-width="3" stroke-linejoin="round">' +
      '<g transform="rotate(-13 128 96)">' +
      '<rect x="80" y="44" width="76" height="102" rx="5" fill="var(--screen-2)"/>' +
      '<path d="M88 52h60M88 62h60M88 72h60M88 82h60M88 92h60M88 102h60M88 112h60M88 122h60M88 132h60" stroke-width="1.4" opacity=".55" stroke="var(--marigold)"/>' +
      '</g>' +
      '<g transform="rotate(4 214 96)">' +
      '<rect x="172" y="46" width="78" height="104" rx="5" fill="var(--paper-raised)"/>' +
      '<path d="M211 68l5.4 11.6 12.6 1.6-9.3 8.7 2.5 12.4-11.2-6.2-11.2 6.2 2.5-12.4-9.3-8.7 12.6-1.6z" fill="var(--game)"/>' +
      '</g>' +
      '<rect x="120" y="52" width="82" height="108" rx="5" fill="var(--paper-raised)"/>' +
      '<path d="M148 86l6.2 13.4 14.6 1.8-10.7 10 2.8 14.3-12.9-7.1-12.9 7.1 2.8-14.3-10.7-10 14.6-1.8z" fill="var(--game)"/>' +
      '</g>' +
      '</svg>',
    reflex:
      '<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' +
      '<rect width="320" height="180" fill="var(--game-soft)"/>' +
      '<circle cx="188" cy="92" r="66" fill="none" stroke="var(--ink)" stroke-width="2.5" opacity=".35"/>' +
      '<circle cx="188" cy="92" r="46" fill="none" stroke="var(--ink)" stroke-width="3" opacity=".55"/>' +
      '<circle cx="188" cy="92" r="26" fill="var(--marigold)" stroke="var(--ink)" stroke-width="3"/>' +
      '<path d="M198 62 176 104h13l-4 26 24-42h-14z" fill="var(--ink)"/>' +
      '<g stroke="var(--ink)" stroke-width="3" stroke-linecap="round" opacity=".75">' +
      '<path d="M34 66h40M26 90h30M46 114h44"/></g>' +
      '</svg>',
    brain:
      '<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' +
      '<rect width="320" height="180" fill="var(--game-soft)"/>' +
      '<circle cx="160" cy="90" r="62" fill="var(--paper-raised)" stroke="var(--ink)" stroke-width="3"/>' +
      '<path d="M118 96c0-16 14-26 28-22 6-16 30-18 38-4 16-2 26 10 22 24 10 6 10 20 0 26-2 12-16 18-26 12-6 12-24 14-32 4-12 6-26-2-24-14-8-6-8-20-2-26" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round"/>' +
      '<path d="M138 92c4-8 14-10 20-4M166 78c8-2 14 4 14 12M158 112c8 2 14-2 16-8" stroke="var(--ink)" stroke-width="2.6" stroke-linecap="round"/>' +
      '<circle cx="240" cy="120" r="12" fill="var(--game)" stroke="var(--ink)" stroke-width="2.5"/>' +
      '<path d="M240 112v8l6 4" stroke="var(--ink)" stroke-width="2.2" stroke-linecap="round"/>' +
      '<rect x="50" y="36" width="26" height="34" rx="3" fill="var(--paper-raised)" stroke="var(--ink)" stroke-width="2.5" transform="rotate(-8 63 53)"/>' +
      '</svg>',
    flag:
      '<svg viewBox="0 0 320 180" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">' +
      '<rect width="320" height="180" fill="var(--game-soft)"/>' +
      '<g stroke="var(--ink)" stroke-width="2.5" fill="none" opacity=".35">' +
      '<circle cx="242" cy="128" r="52"/><ellipse cx="242" cy="128" rx="21" ry="52"/>' +
      '<path d="M190 128h104M194 104h96M194 152h96"/></g>' +
      '<path d="M104 34v124" stroke="var(--ink)" stroke-width="6" stroke-linecap="round"/>' +
      '<path d="M108 40h108l-14 24 14 24H108z" fill="var(--paper-raised)" stroke="var(--ink)" stroke-width="3"/>' +
      '<path d="M108 40h36l-8 48h-28z" fill="var(--game)" stroke="var(--ink)" stroke-width="3"/>' +
      '<path d="M126 58l4 9 10 1-7.4 7 2 10-8.6-5-8.6 5 2-10-7.4-7 10-1z" fill="var(--marigold)" stroke="var(--ink)" stroke-width="1.6"/>' +
      '</svg>'
  };

  function gameArt(id) {
    return ART[id] || '';
  }

  /* Memory symbols: eight clearly different silhouettes. */
  var GLYPHS = {
    star:
      '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M32 7l7.1 15.9 17.2 2-12.7 12 3.6 17-15.2-8.8L16.8 54l3.6-17-12.7-12 17.2-2z" fill="currentColor" stroke="var(--ink)" stroke-width="3.4" stroke-linejoin="round"/></svg>',
    bolt:
      '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M36 6 16 36h12l-4 22 24-33H34z" fill="currentColor" stroke="var(--ink)" stroke-width="3.4" stroke-linejoin="round"/></svg>',
    ring:
      '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><circle cx="32" cy="32" r="19" fill="none" stroke="currentColor" stroke-width="10"/><circle cx="32" cy="32" r="19" fill="none" stroke="var(--ink)" stroke-width="2.4"/></svg>',
    triangle:
      '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M32 9 56 53H8z" fill="currentColor" stroke="var(--ink)" stroke-width="3.4" stroke-linejoin="round"/></svg>',
    plus:
      '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M26 8h12v18h18v12H38v18H26V38H8V26h18z" fill="currentColor" stroke="var(--ink)" stroke-width="3.4" stroke-linejoin="round"/></svg>',
    crescent:
      '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M46 10a25 25 0 1 0 0 44 26 26 0 0 1 0-44z" fill="currentColor" stroke="var(--ink)" stroke-width="3.4" stroke-linejoin="round"/></svg>',
    diamond:
      '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M32 6l26 26-26 26L6 32z" fill="currentColor" stroke="var(--ink)" stroke-width="3.4" stroke-linejoin="round"/></svg>',
    zigzag:
      '<svg viewBox="0 0 64 64" aria-hidden="true" focusable="false"><path d="M9 44 22 20l10 20 10-20 13 24" fill="none" stroke="currentColor" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 44 22 20l10 20 10-20 13 24" fill="none" stroke="var(--ink)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>'
  };

  function glyph(name) {
    return GLYPHS[name] || GLYPHS.star;
  }

  /* ---- Flags ---- */

  function star(cx, cy, r, fill) {
    var pts = [];
    for (var i = 0; i < 10; i++) {
      var rad = i % 2 === 0 ? r : r * 0.42;
      var a = -Math.PI / 2 + (Math.PI * i) / 5;
      pts.push((cx + rad * Math.cos(a)).toFixed(2) + ',' + (cy + rad * Math.sin(a)).toFixed(2));
    }
    return '<polygon points="' + pts.join(' ') + '" fill="' + (fill || '#fff') + '"/>';
  }

  function bands(colors) {
    var h = 40 / colors.length;
    return colors.map(function (color, index) {
      return '<rect y="' + (index * h).toFixed(3) + '" width="60" height="' + h.toFixed(3) + '" fill="' + color + '"/>';
    }).join('');
  }

  function repeatBand(a, b, count) {
    var list = [];
    for (var i = 0; i < count; i++) list.push(i % 2 === 0 ? a : b);
    return bands(list);
  }

  function chakra(cx, cy, r) {
    var spokes = '';
    for (var i = 0; i < 24; i++) {
      var a = (Math.PI * 2 * i) / 24;
      spokes +=
        '<line x1="' + cx + '" y1="' + cy + '" x2="' + (cx + r * Math.cos(a)).toFixed(2) +
        '" y2="' + (cy + r * Math.sin(a)).toFixed(2) + '"/>';
    }
    return (
      '<g stroke="#000080" stroke-width="0.5">' + spokes +
      '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke-width="0.75"/>' +
      '<circle cx="' + cx + '" cy="' + cy + '" r="1.1" fill="#000080" stroke="none"/></g>'
    );
  }

  function flagSvg(body) {
    return (
      '<svg viewBox="0 0 60 40" role="presentation" focusable="false" preserveAspectRatio="xMidYMid meet">' +
      body + '</svg>'
    );
  }

  var FLAGS = {
    JP: flagSvg('<rect width="60" height="40" fill="#fff"/><circle cx="30" cy="20" r="8.2" fill="#bc002d"/>'),
    FR: flagSvg('<rect width="20" height="40" fill="#0055a4"/><rect x="20" width="20" height="40" fill="#fff"/><rect x="40" width="20" height="40" fill="#ef4135"/>'),
    IT: flagSvg('<rect width="20" height="40" fill="#008c45"/><rect x="20" width="20" height="40" fill="#fff"/><rect x="40" width="20" height="40" fill="#cd212a"/>'),
    DE: flagSvg('<rect width="60" height="13.34" fill="#000"/><rect y="13.33" width="60" height="13.34" fill="#dd0000"/><rect y="26.66" width="60" height="13.34" fill="#ffce00"/>'),
    IN: flagSvg('<rect width="60" height="13.34" fill="#ff9933"/><rect y="13.33" width="60" height="13.34" fill="#fff"/><rect y="26.66" width="60" height="13.34" fill="#138808"/>' + chakra(30, 20, 4.9)),
    SE: flagSvg('<rect width="60" height="40" fill="#006aa7"/><rect x="17" width="6" height="40" fill="#fecc00"/><rect y="17" width="60" height="6" fill="#fecc00"/>'),
    PL: flagSvg('<rect width="60" height="20" fill="#fff"/><rect y="20" width="60" height="20" fill="#dc143c"/>'),
    NG: flagSvg('<rect width="20" height="40" fill="#008751"/><rect x="20" width="20" height="40" fill="#fff"/><rect x="40" width="20" height="40" fill="#008751"/>'),
    NL: flagSvg('<rect width="60" height="13.34" fill="#ae1c28"/><rect y="13.33" width="60" height="13.34" fill="#fff"/><rect y="26.66" width="60" height="13.34" fill="#21468b"/>'),
    BE: flagSvg('<rect width="20" height="40" fill="#000"/><rect x="20" width="20" height="40" fill="#fdda24"/><rect x="40" width="20" height="40" fill="#ef3340"/>'),
    DK: flagSvg('<rect width="60" height="40" fill="#c8102e"/><rect x="20" width="6" height="40" fill="#fff"/><rect y="17" width="60" height="6" fill="#fff"/>'),
    FI: flagSvg('<rect width="60" height="40" fill="#fff"/><rect x="18" width="8" height="40" fill="#002f6c"/><rect y="16" width="60" height="8" fill="#002f6c"/>'),
    IE: flagSvg('<rect width="20" height="40" fill="#169b62"/><rect x="20" width="20" height="40" fill="#fff"/><rect x="40" width="20" height="40" fill="#ff883e"/>'),
    AT: flagSvg('<rect width="60" height="13.34" fill="#ed2939"/><rect y="13.33" width="60" height="13.34" fill="#fff"/><rect y="26.66" width="60" height="13.34" fill="#ed2939"/>'),
    NO: flagSvg('<rect width="60" height="40" fill="#ba0c2f"/><rect x="16" width="10" height="40" fill="#fff"/><rect y="15" width="60" height="10" fill="#fff"/><rect x="19" width="4" height="40" fill="#00205b"/><rect y="18" width="60" height="4" fill="#00205b"/>'),
    TR: flagSvg('<rect width="60" height="40" fill="#e30a17"/><circle cx="24" cy="20" r="9" fill="#fff"/><circle cx="26.6" cy="20" r="7.2" fill="#e30a17"/>' + star(36.4, 20, 4.6)),
    BD: flagSvg('<rect width="60" height="40" fill="#006a4e"/><circle cx="26" cy="20" r="8.2" fill="#f42a41"/>'),
    US: flagSvg(repeatBand('#b22234', '#ffffff', 13) +
      '<rect width="27" height="21.54" fill="#3c3b6e"/>' +
      '<g fill="#fff">' +
      '<circle cx="3.2" cy="2.8" r="0.85"/><circle cx="8.6" cy="2.8" r="0.85"/><circle cx="14" cy="2.8" r="0.85"/><circle cx="19.4" cy="2.8" r="0.85"/><circle cx="24.8" cy="2.8" r="0.85"/>' +
      '<circle cx="3.2" cy="8.2" r="0.85"/><circle cx="8.6" cy="8.2" r="0.85"/><circle cx="14" cy="8.2" r="0.85"/><circle cx="19.4" cy="8.2" r="0.85"/><circle cx="24.8" cy="8.2" r="0.85"/>' +
      '<circle cx="3.2" cy="13.6" r="0.85"/><circle cx="8.6" cy="13.6" r="0.85"/><circle cx="14" cy="13.6" r="0.85"/><circle cx="19.4" cy="13.6" r="0.85"/><circle cx="24.8" cy="13.6" r="0.85"/>' +
      '<circle cx="3.2" cy="19" r="0.85"/><circle cx="8.6" cy="19" r="0.85"/><circle cx="14" cy="19" r="0.85"/><circle cx="19.4" cy="19" r="0.85"/><circle cx="24.8" cy="19" r="0.85"/>' +
      '</g>'),
    GB: flagSvg('<rect width="60" height="40" fill="#012169"/>' +
      '<path d="M0 0 60 40M60 0 0 40" stroke="#fff" stroke-width="9"/>' +
      '<path d="M0 0 60 40M60 0 0 40" stroke="#c8102e" stroke-width="3.6"/>' +
      '<rect x="25" width="10" height="40" fill="#fff"/><rect y="15" width="60" height="10" fill="#fff"/>' +
      '<rect x="27" width="6" height="40" fill="#c8102e"/><rect y="17" width="60" height="6" fill="#c8102e"/>'),
    CA: flagSvg('<rect width="60" height="40" fill="#fff"/><rect width="15" height="40" fill="#d80621"/><rect x="45" width="15" height="40" fill="#d80621"/>' +
      '<polygon points="30,8 32.5,14 37,12 35,19 41,18 38,24 42,27 33,27.5 33,32 27,32 27,27.5 18,27 22,24 19,18 25,19 23,12 27.5,14" fill="#d80621"/>'),
    BR: flagSvg('<rect width="60" height="40" fill="#009c3b"/><polygon points="30,5 55,20 30,35 5,20" fill="#ffdf00"/>' +
      '<circle cx="30" cy="20" r="8" fill="#002776"/><path d="M21.5 18 Q30 24 38.5 19" fill="none" stroke="#fff" stroke-width="2"/>'),
    CH: flagSvg('<rect width="60" height="40" fill="#d52b1e"/><rect x="26.7" y="11" width="6.6" height="18" fill="#fff"/><rect x="21" y="16.7" width="18" height="6.6" fill="#fff"/>'),
    KR: flagSvg('<rect width="60" height="40" fill="#fff"/><circle cx="30" cy="20" r="9" fill="#cd2e3a"/>' +
      '<path d="M21 20a9 9 0 0 0 18 0z" fill="#0047a0"/><circle cx="25.5" cy="20" r="4.5" fill="#cd2e3a"/><circle cx="34.5" cy="20" r="4.5" fill="#0047a0"/>' +
      '<g stroke="#000" stroke-width="1.5"><path d="M5 8h8M5 10.2h8M5 12.4h8"/><path d="M47 27.6h8M47 29.8h8M47 32h8"/>' +
      '<g transform="rotate(45 48 11)"><path d="M44 8h8M44 10.2h8M44 12.4h8"/></g>' +
      '<g transform="rotate(45 12 29)"><path d="M8 26h8M8 28.2h8M8 30.4h8"/></g></g>'),
    PT: flagSvg('<rect width="24" height="40" fill="#046a38"/><rect x="24" width="36" height="40" fill="#da291c"/>' +
      '<circle cx="24" cy="20" r="7" fill="#ffe900"/><rect x="21" y="16" width="6" height="8" rx="1" fill="#fff" stroke="#da291c" stroke-width="1"/>'),
    GR: flagSvg(repeatBand('#0d5eaf', '#ffffff', 9) +
      '<rect width="25" height="22.22" fill="#0d5eaf"/><rect x="10.4" width="4.2" height="22.22" fill="#fff"/><rect y="9" width="25" height="4.2" fill="#fff"/>'),
    CZ: flagSvg('<rect width="60" height="20" fill="#fff"/><rect y="20" width="60" height="20" fill="#d7141a"/><path d="M0 0l30 20L0 40z" fill="#11457e"/>'),
    AR: flagSvg('<rect width="60" height="13.34" fill="#74acdf"/><rect y="13.33" width="60" height="13.34" fill="#fff"/><rect y="26.66" width="60" height="13.34" fill="#74acdf"/>' +
      '<circle cx="30" cy="20" r="3" fill="#f6b40e" stroke="#85340a" stroke-width="0.6"/>'),
    KE: flagSvg('<rect width="60" height="13" fill="#000"/><rect y="13" width="60" height="2" fill="#fff"/><rect y="15" width="60" height="10" fill="#bb0000"/>' +
      '<rect y="25" width="60" height="2" fill="#fff"/><rect y="27" width="60" height="13" fill="#006600"/>' +
      '<ellipse cx="30" cy="20" rx="6.5" ry="9.5" fill="#bb0000" stroke="#fff" stroke-width="1.2"/>' +
      '<path d="M27 12l6 16M33 12l-6 16" stroke="#fff" stroke-width="1.4"/><path d="M30 15v10" stroke="#000" stroke-width="1.2"/>'),
    MY: flagSvg(repeatBand('#cc0001', '#ffffff', 14) +
      '<rect width="30" height="20" fill="#010066"/>' +
      '<circle cx="11" cy="10" r="5.5" fill="#ffcc00"/><circle cx="13" cy="10" r="4.6" fill="#010066"/>' + star(22, 10, 4.4, '#ffcc00')),
    PH: flagSvg('<rect width="60" height="20" fill="#0038a8"/><rect y="20" width="60" height="20" fill="#ce1126"/>' +
      '<path d="M0 0l24 20L0 40z" fill="#fff"/><circle cx="8" cy="20" r="3.2" fill="#fcd116"/>' +
      star(4, 5, 1.9, '#fcd116') + star(4, 35, 1.9, '#fcd116') + star(19, 20, 1.9, '#fcd116')),
    NP: flagSvg('<path d="M8 4 L44 17 L26 22 L46 36 L8 36 Z" fill="#dc143c" stroke="#003893" stroke-width="2.5" stroke-linejoin="round"/>' +
      '<circle cx="17" cy="14" r="3" fill="#fff"/><circle cx="18.2" cy="13.2" r="2.6" fill="#dc143c"/>' +
      '<circle cx="21" cy="28" r="3.6" fill="#fff"/>'),
    QA: flagSvg('<rect width="60" height="40" fill="#fff"/><path d="M20 0 L14 4.44 L20 8.89 L14 13.33 L20 17.78 L14 22.22 L20 26.67 L14 31.11 L20 35.56 L14 40 L60 40 L60 0 Z" fill="#8a1538"/>')
  };

  function flag(code) {
    return FLAGS[code] || FLAGS.JP;
  }

  function flagCodes() {
    return Object.keys(FLAGS);
  }

  /* Standalone SVG file text for assets/flags/<code>.svg. */
  function flagFileSvg(code) {
    if (!FLAGS[code]) return null;
    return FLAGS[code].replace(/^<svg[^>]*>/, '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 40">');
  }

  GZ.art = {
    icon: icon,
    gameMark: gameMark,
    gameArt: gameArt,
    glyph: glyph,
    flag: flag,
    flagCodes: flagCodes,
    flagFileSvg: flagFileSvg
  };
})(typeof window !== 'undefined' ? window : globalThis);
