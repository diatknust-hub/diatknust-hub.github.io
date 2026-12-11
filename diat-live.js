/* DIAT live stream
 * ---------------------------------------------------------------------------
 * Puts the YouTube live stream on two pages of the site:
 *   - index.html      a card at the front of the "What's Trending" row
 *   - community.html  a Live Stream section just under the page heading
 * and, right after it on both pages, the anniversary programme:
 *   - index.html      a second card, right after the live card
 *   - community.html  stacked under the speakers card (below Watch on YouTube)
 *
 * The live stream comes from diat-live.json (video link, start time,
 * poster picture and so on), so going live is a one-file edit.
 * The programme comes from diat-programme.json. Each file works on its own:
 * if one is missing, switched off or broken, only its part is left out and
 * the rest of the page is not affected.
 * The picture on the live card is loaded from Cloudinary
 * (IMG-20261210-WA0003_toko6t) unless diat-live.json names another picture.
 *
 * What the visitor sees changes by itself with the clock:
 *   no video link yet  ->  COMING SOON
 *   before the start   ->  UPCOMING
 *   after the start    ->  LIVE
 *   after the end      ->  REPLAY (the same YouTube link plays the recording)
 * Times in diat-live.json are Ghana time (GMT) unless a zone is written.
 *
 * It does not count viewers or show view numbers: YouTube keeps those (YouTube Studio).
 * Private test: index.html?live_test=<YouTube link>&live_state=live (see live-test.html).
 *   Only the person who opens that address sees it.
 * ------------------------------------------------------------------------- */
(function () {
  'use strict';

  var CONFIG_URL = 'diat-live.json';
  var PROGRAMME_URL = 'diat-programme.json';
  var UPDATES_URL = 'diat-updates.json';
  var POSTER_URL = 'https://res.cloudinary.com/diatknust/image/upload/q_auto,f_auto,w_1600/IMG-20261210-WA0003_toko6t.jpg';          /* the launch poster on Cloudinary, used unless diat-live.json names another picture */
  var POSTER_ALT = 'DIAT Anniversary Launch and Gallery Commissioning, 17 December 2026, 10 AM, DIAT Compound. Theme: 50 Years of Indigenous Innovation: Honouring Heritage, Inspiring the Future.';
  var SPEAKERS_URL = 'https://res.cloudinary.com/diatknust/image/upload/q_auto,f_auto,w_1600/IMG-20261210-WA0002_wspnmc.jpg';
  var SPEAKERS_CAPTION = 'Special Guests and Keynote Speakers';
  var DEFAULT_TITLE = 'DIAT@50 Anniversary Launch';
  var LIVE_HOURS = 6;                 /* how long after the start the badge says LIVE, if no end time is given */
  var LOOKAHEAD_MS = 36 * 3600000;    /* the page flips the badge by itself only if the change is within 36 hours */

  var TEXT = {
    soon:     { badge: 'Coming soon', eyebrow: 'Coming soon',     cta: 'Watch live',   note: '' },
    upcoming: { badge: 'Upcoming',    eyebrow: 'Live on YouTube', cta: 'Watch here',   note: 'Watch it live right here on this page, or on our YouTube channel.' },
    live:     { badge: 'Live',        eyebrow: 'Live now',        cta: 'Watch live',   note: 'We are live now. Join us right here.' },
    replay:   { badge: 'Replay',      eyebrow: 'Watch again',     cta: 'Watch replay', note: 'Missed it? Watch the full recording.' }
  };

  var CAN_DIALOG = typeof HTMLDialogElement === 'function' && typeof document.createElement('dialog').showModal === 'function';

  /* ---------------------------------------------------------------- styles */
  var CSS = [
    /* the little status badge (LIVE / UPCOMING / ...) */
    '.diat-live-badge{position:absolute;top:10px;left:10px;z-index:1;display:inline-flex;align-items:center;gap:6px;padding:5px 11px;border-radius:999px;font:700 .68rem/1 var(--ff-body,system-ui,sans-serif);letter-spacing:.08em;text-transform:uppercase;color:#fff;background:var(--clr-indigo,#1a1a4e);box-shadow:0 2px 8px rgba(0,0,0,.25)}',
    '.diat-live-badge__dot{display:none;width:8px;height:8px;border-radius:50%;background:#fff}',
    '.diat-live--live .diat-live-badge{background:#c62828}',
    '.diat-live--live .diat-live-badge__dot{display:inline-block;animation:diat-live-pulse 1.5s ease-in-out infinite}',
    '.diat-live--upcoming .diat-live-badge{background:var(--clr-gold,#c9952a);color:var(--clr-indigo,#1a1a4e)}',
    '@keyframes diat-live-pulse{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.45;transform:scale(.75)}}',
    '@media (prefers-reduced-motion:reduce){.diat-live-badge__dot{animation:none}}',

    /* the card in the What's Trending row (it also carries the row's own card classes, so size, hover and snap behave like its neighbours) */
    '.diat-live-card .diat-live-media{background:#0a4a28}',
    '.diat-live-card .diat-live-img{width:100%;height:100%;display:block;object-fit:cover}',
    '.diat-live-card .diat-live-badge{top:8px;left:8px;padding:4px 9px;font-size:.62rem}',
    '.diat-live-card:not([href]){cursor:default}',
    '.diat-live-card:not([href]):hover{transform:none;box-shadow:0 8px 22px rgba(0,0,0,.12)}',
    '.diat-live-play{position:absolute;right:10px;top:10px;width:38px;height:38px;padding-left:2px;box-sizing:border-box;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:.85rem;background:var(--clr-gold,#c9952a);color:var(--clr-indigo,#1a1a4e);box-shadow:0 2px 8px rgba(0,0,0,.3)}',
    '.diat-live--soon .diat-live-play{display:none}',
    '.diat-live-card.diat-live--live .diat-live-when{color:#c62828;font-weight:700}',
    '.diat-live-card{scroll-margin-top:calc(var(--nav-height,68px) + 24px)}',   /* a link ending in #live-card stops just below the sticky menu bar */

    /* the section on the Community page */
    '.diat-live-band{scroll-margin-top:calc(var(--nav-height,68px) + 8px)}',   /* a link that jumps here stops just below the sticky menu bar */
    '.diat-live-band .dept-section__header{text-align:center;max-width:680px;margin-inline:auto}',
    '.diat-live-band .dept-section__rule{margin-inline:auto}',
    '.diat-live-stage{position:relative;width:100%;max-width:960px;margin:var(--sp-xl,32px) auto 0;aspect-ratio:16/9;border-radius:var(--radius-lg,16px);overflow:hidden;box-shadow:0 16px 40px rgba(0,0,0,.22);background:#0a4a28}',
    '.diat-live-poster{position:absolute;top:0;right:0;bottom:0;left:0;display:block;width:100%;height:100%;margin:0;padding:0;border:0;background:#0a4a28;color:inherit;text-decoration:none;font:inherit}',
    'a.diat-live-poster{cursor:pointer}',
    '.diat-live-band .diat-live-img{display:block;width:100%;height:100%;object-fit:cover}',
    '.diat-live-stage iframe{position:absolute;top:0;left:0;width:100%;height:100%;border:0;display:block}',
    '.diat-live-band .diat-live-badge{top:16px;left:16px;padding:6px 13px;font-size:.78rem}',
    '.diat-live-band .dept-section__title{margin:0;font-family:"LatoBlack","Lato",sans-serif!important;font-size:1.45rem;font-weight:700;line-height:1.2;letter-spacing:normal;color:var(--clr-indigo,#1a1a4e);scroll-margin-top:calc(var(--nav-height,68px) + 24px)}',   /* same look as "Anniversary Programme"; a link ending in #live-stream stops with this line just below the sticky menu bar */
    '.diat-live-band .dept-section__eyebrow{margin:12px 0 0}',                                       /* the line under the title: the countdown, or Coming soon / Live now / Watch again */
    '.diat-live-band .diat-live-count{font-family:"LatoRegular","Lato",sans-serif;font-size:var(--fs-2xl);font-weight:700;line-height:var(--lh-heading);letter-spacing:var(--ls-tight);text-transform:none;text-wrap:balance;font-variant-numeric:tabular-nums}',   /* same font and size as the title used to have */
    '.diat-live-count__u{white-space:nowrap}',
    '.diat-live-cta{position:absolute;right:16px;top:16px;display:inline-flex;align-items:center;gap:8px;padding:10px 20px;border-radius:999px;font:700 .95rem/1 var(--ff-body,system-ui,sans-serif);background:var(--clr-gold,#c9952a);color:var(--clr-indigo,#1a1a4e);box-shadow:0 4px 14px rgba(0,0,0,.3)}',
    'a.diat-live-poster:hover .diat-live-cta{filter:brightness(1.07)}',
    '.diat-live-meta{max-width:680px;margin:var(--sp-lg,24px) auto 0;text-align:center}',
    '.diat-live-meta p{margin:0}',
    '.diat-live-meta p:empty{display:none}',
    '.diat-live-when--band{font:700 1.15rem/1.4 var(--ff-body,system-ui,sans-serif);color:var(--clr-indigo,#1a1a4e)}',
    '.diat-live-meta .diat-live-local{margin-top:2px;font-size:.9rem;color:var(--clr-text-secondary,#52514e)}',
    '.diat-live-meta .diat-live-note{margin-top:var(--sp-sm,12px);line-height:1.6;color:var(--clr-text-secondary,#52514e)}',

    /* the YouTube button */
    '.diat-live-actions{display:flex;flex-wrap:wrap;gap:10px;justify-content:center;margin-top:var(--sp-md,16px)}',
    '.diat-live-pill{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:10px 20px;border-radius:999px;border:0;font:700 .85rem/1 var(--ff-body,system-ui,sans-serif);text-decoration:none;color:#fff;cursor:pointer;transition:filter .16s}',
    '.diat-live-pill:hover{filter:brightness(1.12)}',
    '.diat-live-pill--yt{background:#c00}',

    /* the anniversary programme: a card in the What's Trending row, and a panel beside the video on the Community page */
    '.diat-prog-card .diat-prog-media{display:flex;flex-direction:column;justify-content:space-between;box-sizing:border-box;padding:14px 16px 12px;color:#fff;background:linear-gradient(155deg,#0e6a37 0%,#0a4a28 58%,#073a1f 100%)}',
    '.diat-prog-media__eyebrow{font:700 .62rem/1 var(--ff-body,system-ui,sans-serif);letter-spacing:.14em;color:#ebbb4f}',
    '.diat-prog-media__num{align-self:center;font:800 4.4rem/1 var(--ff-display,Georgia,serif);color:#ebbb4f}',
    '.diat-prog-track{position:relative;display:flex}',
    '.diat-prog-track__line{position:absolute;top:4px;height:2px;background:rgba(235,187,79,.45)}',
    '.diat-prog-track__m{position:relative;flex:1 1 0;min-width:0;display:flex;flex-direction:column;align-items:center;gap:6px;font:700 .56rem/1 var(--ff-body,system-ui,sans-serif);letter-spacing:.08em;color:rgba(255,255,255,.88)}',
    '.diat-prog-track__dot{display:block;width:10px;height:10px;border-radius:50%;background:#ebbb4f;box-shadow:0 0 0 3px #0a4a28}',

    '.diat-prog{box-sizing:border-box;min-width:0;padding:26px 28px 24px;border-radius:var(--radius-lg,16px);background:#fff;box-shadow:0 16px 40px rgba(0,0,0,.14);text-align:left;scroll-margin-top:calc(var(--nav-height,68px) + 16px)}',
    '.diat-prog__eyebrow{display:block;font:700 .68rem/1 var(--ff-body,system-ui,sans-serif);letter-spacing:.12em;text-transform:uppercase;color:var(--clr-gold-dark,#9a6f10)}',
    '.diat-prog__title{margin:8px 0 0;font:700 1.45rem/1.2 var(--ff-display,Georgia,serif);color:var(--clr-indigo,#1a1a4e)}',
    '.diat-prog__head::after{content:"";display:block;width:44px;height:3px;margin:14px 0 22px;border-radius:2px;background:var(--clr-gold,#c9952a)}',
    '.diat-prog__list{list-style:none;margin:0;padding:0}',
    '.diat-prog__group{position:relative;display:grid;grid-template-columns:54px minmax(0,1fr);column-gap:16px;padding-bottom:18px}',
    '.diat-prog__group:last-child{padding-bottom:0}',
    '.diat-prog__group:not(:last-child)::before{content:"";position:absolute;left:26px;top:50px;bottom:4px;width:2px;background:rgba(201,149,42,.35)}',
    '.diat-prog__when{box-sizing:border-box;align-self:start;width:54px;min-height:46px;padding:6px 2px;border-radius:10px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;background:var(--clr-indigo,#1a1a4e);color:#fff;text-align:center;overflow-wrap:anywhere;font:700 .66rem/1.2 var(--ff-body,system-ui,sans-serif)}',
    '.diat-prog__mon{font:800 .82rem/1 var(--ff-body,system-ui,sans-serif);letter-spacing:.08em;text-transform:uppercase}',
    '.diat-prog__yr{font:600 .62rem/1 var(--ff-body,system-ui,sans-serif);opacity:.75}',
    '.diat-prog__items{display:flex;flex-direction:column;justify-content:center;gap:9px;min-height:46px;min-width:0}',
    '.diat-prog__name{display:block;overflow-wrap:anywhere;font:700 .95rem/1.35 var(--ff-body,system-ui,sans-serif);color:var(--clr-text-primary,#141414)}',
    '.diat-prog__detail{display:block;overflow-wrap:anywhere;margin-top:2px;font:500 .8rem/1.4 var(--ff-body,system-ui,sans-serif);color:var(--clr-text-secondary,#52514e)}',
    '.diat-prog__note{margin:18px 0 0;padding-top:14px;border-top:1px solid rgba(0,0,0,.08);font:500 .82rem/1.5 var(--ff-body,system-ui,sans-serif);color:var(--clr-text-secondary,#52514e)}',
    '.diat-prog--bare{max-width:720px;margin:var(--sp-xl,32px) auto 0}',
    '.diat-prog--bare .diat-prog__head{display:none}',
    '.diat-live-grid{margin-top:var(--sp-xl,32px)}',
    '.diat-live-grid .diat-live-stage{margin-top:0}',
    '.diat-live-grid .diat-prog{width:100%;max-width:960px;margin:var(--sp-xl,32px) auto 0}',

    /* the speakers & special guests card directly under Watch on YouTube */
    '.diat-live-speakers{max-width:960px;margin:var(--sp-xl,32px) auto 0;text-align:center}',
    '.diat-live-speakers__card{display:block;width:100%;padding:0;border:0;border-radius:var(--radius-lg,16px);overflow:hidden;background:#0a4a28;box-shadow:0 16px 40px rgba(0,0,0,.22);cursor:pointer;transition:transform .2s ease,box-shadow .2s ease}',
    '.diat-live-speakers__card:hover{transform:translateY(-2px);box-shadow:0 20px 46px rgba(0,0,0,.28)}',
    '.diat-live-speakers__card:focus-visible{outline:3px solid var(--clr-gold,#c9952a);outline-offset:4px}',
    '.diat-live-speakers__img{display:block;width:100%;height:auto}',
    '.diat-live-speakers__caption{margin:var(--sp-md,16px) 0 0;font:700 1.15rem/1.35 var(--ff-body,system-ui,sans-serif);color:var(--clr-indigo,#1a1a4e)}',

    /* full-size image viewer for the speakers card */
    '.diat-live-img-dlg{box-sizing:border-box;width:min(96vw,1200px);max-width:96vw;max-height:94vh;margin:auto;padding:14px 16px 18px;border:0;border-radius:var(--radius-lg,16px);background:var(--clr-indigo,#1a1a4e);color:#fff;font-family:var(--ff-body,system-ui,sans-serif);box-shadow:0 24px 80px rgba(0,0,0,.6)}',
    '.diat-live-img-dlg::backdrop{background:rgba(8,8,28,.88)}',
    '.diat-live-img-dlg__head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:10px}',
    '.diat-live-img-dlg__title{margin:0;font:700 1rem/1.3 var(--ff-body,system-ui,sans-serif);color:#fff}',
    '.diat-live-img-dlg__img{display:block;max-width:100%;max-height:calc(94vh - 88px);width:auto;height:auto;margin:0 auto;border-radius:10px}',

    /* the pop-up player used by the home page card */
    'html.diat-live-lock{overflow:hidden}',
    '.diat-live-dlg{box-sizing:border-box;width:94vw;width:min(960px,94vw,calc((94vh - 7rem) * 1.7778));max-width:none;max-height:94vh;margin:auto;padding:0;border:0;border-radius:var(--radius-lg,16px);overflow:hidden;background:var(--clr-indigo,#1a1a4e);color:#fff;font-family:var(--ff-body,system-ui,sans-serif);box-shadow:0 24px 80px rgba(0,0,0,.55)}',
    '.diat-live-dlg::backdrop{background:rgba(8,8,28,.8)}',
    '.diat-live-dlg__bar{display:flex;align-items:center;gap:12px;padding:10px 12px 10px 16px}',
    '.diat-live-dlg__bar .diat-live-badge{position:static;flex:none;box-shadow:none}',
    '.diat-live-dlg__title{flex:1;min-width:0;margin:0;font:700 1rem/1.3 var(--ff-body,system-ui,sans-serif);color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.diat-live-dlg__close{flex:none;width:40px;height:40px;padding:0;border:0;border-radius:50%;background:rgba(255,255,255,.14);color:#fff;font:400 1.7rem/1 system-ui,sans-serif;cursor:pointer}',
    '.diat-live-dlg__close:hover{background:rgba(255,255,255,.26)}',
    '.diat-live-dlg__close:focus-visible{outline:2px solid #fff;outline-offset:2px}',
    '.diat-live-dlg__video{position:relative;aspect-ratio:16/9;background:#000}',
    '.diat-live-dlg__video iframe{position:absolute;top:0;left:0;width:100%;height:100%;border:0}',
    '.diat-live-dlg__foot{display:flex;flex-wrap:wrap;align-items:center;gap:8px 16px;padding:12px 16px}',
    '.diat-live-dlg__when{flex:1 1 220px;font-size:.85rem;line-height:1.4;color:rgba(255,255,255,.85)}',
    '.diat-live-dlg__foot .diat-live-actions{margin-top:0;justify-content:flex-end}',

    '@media (max-width:600px){',
    '.diat-live-cta{right:10px;top:10px;width:36px;height:36px;padding:0 0 0 2px;box-sizing:border-box;justify-content:center;gap:0;font-size:.8rem}',   /* on a phone the poster is small, so the button is just the round play arrow (the whole poster is still the link) */
    '.diat-live-cta span + span{display:none}',
    '.diat-live-band .diat-live-badge{top:10px;left:10px;padding:5px 10px;font-size:.66rem}',
    '.diat-live-when--band{font-size:1rem}',
    '.diat-live-band .dept-section__title{font-size:1.28rem}',
    '.diat-live-dlg__foot .diat-live-actions{justify-content:flex-start}',
    '.diat-prog{padding:22px 18px 20px}',
    '.diat-prog__title{font-size:1.28rem}',
    '.diat-prog-card .diat-prog-media{padding:12px 14px 10px}',
    '.diat-prog-media__num{font-size:3.5rem}',
    '}'
  ].join('\n');

  function injectCss() {
    if (document.getElementById('diat-live-css')) return;
    var s = document.createElement('style');
    s.id = 'diat-live-css';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  /* --------------------------------------------------------------- helpers */
  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  /* only https links, or a file on this site; anything else (javascript:, data:, http:) is ignored */
  function webUrl(u) {
    if (typeof u !== 'string') return '';
    u = u.trim();
    if (!u) return '';
    if (/^https:\/\//i.test(u)) return u;
    if (/^(\/\/|[a-z][a-z0-9+.\-]*:)/i.test(u)) return '';
    return u;
  }

  /* accepts the 11-character code, or any normal YouTube link (watch, youtu.be, live, embed, shorts) */
  function videoId(v) {
    if (typeof v !== 'string') return '';
    v = v.trim();
    if (/^[A-Za-z0-9_\-]{11}$/.test(v)) return v;
    var m = v.match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|live\/|embed\/|shorts\/|v\/))([A-Za-z0-9_\-]{11})/i);
    return m ? m[1] : '';
  }

  /* "2026-12-07T10:00" or "2026-12-07 10:00" -> milliseconds. No zone written = Ghana time (GMT). */
  function parseWhen(s) {
    if (typeof s !== 'string') return null;
    var m = s.trim().match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(?::(\d{2}))?\s*(Z|[+\-]\d{2}:?\d{2})?$/i);
    if (!m) return null;
    var zone = m[4] ? (m[4].toUpperCase() === 'Z' ? 'Z' : m[4].replace(/^([+\-]\d{2}):?(\d{2})$/, '$1:$2')) : 'Z';
    var t = Date.parse(m[1] + 'T' + m[2] + ':' + (m[3] || '00') + zone);
    return isNaN(t) ? null : t;
  }

  /* Ghana is on GMT all year, so UTC is Ghana time */
  function ghanaLabel(ms) {
    if (typeof ms !== 'number' || isNaN(ms)) return '';
    try {
      var d = new Date(ms);
      var day = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(d).replace(',', '');
      var time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(d).replace(/\u202F/g, ' ');
      return day + ', ' + time + ' GMT';
    } catch (e) { return ''; }
  }

  /* the same moment in the visitor's own clock (empty when they are already on GMT) */
  function localLabel(ms) {
    if (typeof ms !== 'number' || isNaN(ms)) return '';
    try {
      var d = new Date(ms);
      if (d.getTimezoneOffset() === 0) return '';
      var time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' }).format(d).replace(/\u202F/g, ' ');
      var localDay = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
      var ghanaDay = d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
      if (localDay !== ghanaDay) {
        time = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).format(d).replace(',', '') + ', ' + time;
      }
      return time;
    } catch (e) { return ''; }
  }

  function endOf(c) {
    return (c.end != null && c.end > c.start) ? c.end : c.start + LIVE_HOURS * 3600000;
  }

  function stateOf(c, now) {
    if (!c.id) return 'soon';
    if (c.forced !== 'auto') return c.forced;
    if (c.start == null) return 'live';
    if (now < c.start) return 'upcoming';
    return now < endOf(c) ? 'live' : 'replay';
  }

  function makeCtx(cfg) {
    var id = videoId(cfg.video_id);
    var forced = String(cfg.status || 'auto').toLowerCase();
    if (['soon', 'upcoming', 'live', 'replay'].indexOf(forced) < 0) forced = 'auto';
    return {
      title: (typeof cfg.title === 'string' && cfg.title.trim()) || DEFAULT_TITLE,
      id: id,
      watchUrl: id ? 'https://www.youtube.com/watch?v=' + id : '',
      start: parseWhen(cfg.start),
      end: parseWhen(cfg.end),
      forced: forced,
      poster: webUrl(cfg.poster),
      speakersImage: webUrl(cfg.speakers_image) || SPEAKERS_URL,
      speakersCaption: (typeof cfg.speakers_caption === 'string' && cfg.speakers_caption.trim()) || SPEAKERS_CAPTION,
      note: typeof cfg.note === 'string' ? cfg.note.trim() : '',
      youtube: webUrl(cfg.youtube).indexOf('https://') === 0 ? webUrl(cfg.youtube) : '',
      test: false,                 /* a private test view (see testRequest) */
      state: 'soon',
      views: []
    };
  }

  function plainClick(e) {
    return e.button === 0 && !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey);
  }

  function badgeEl() {
    var b = el('span', 'diat-live-badge');
    var dot = el('i', 'diat-live-badge__dot');
    dot.setAttribute('aria-hidden', 'true');
    var txt = el('span', 'diat-live-badge__txt');
    b.appendChild(dot);
    b.appendChild(txt);
    return { el: b, txt: txt };
  }

  /* the poster picture you set in diat-live.json, or the launch poster */
  function pictureEl(ctx, w, h, lazy, onFail) {
    var img = document.createElement('img');
    img.className = 'diat-live-img';
    if (w) { img.width = w; img.height = h; }
    if (lazy) img.loading = 'lazy';
    img.draggable = false;
    img.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    img.addEventListener('error', function () {
      if (ctx.poster) { ctx.poster = ''; onFail(); }      /* a poster link that does not load falls back to the logo */
    });
    return img;
  }

  function setPicture(img, ctx) {
    var want = ctx.poster || POSTER_URL;
    if (img.getAttribute('src') !== want) img.setAttribute('src', want);
    img.alt = (ctx.poster && ctx.poster !== POSTER_URL) ? ctx.title : POSTER_ALT;
  }

  function whenText(ctx) {
    return ctx.start == null ? '' : ghanaLabel(ctx.start);
  }

  /* The countdown that takes the place of "Coming soon" above the title: 12 Days : 23 Hours : 12 Mins : 37 Secs.
     It counts down to the start time in diat-live.json and goes back to "Coming soon" if that time passes before a video is added. */
  var COUNT_UNITS = [['Day', 'Days'], ['Hour', 'Hours'], ['Min', 'Mins'], ['Sec', 'Secs']];

  function countdownBuild(box) {
    if (box.classList.contains('diat-live-count')) return;
    box.classList.add('diat-live-count');
    box.setAttribute('role', 'timer');
    box.textContent = '';
    for (var i = 0; i < 4; i++) {
      if (i) box.appendChild(el('span', 'diat-live-count__sep', '\u00A0: '));
      var u = el('span', 'diat-live-count__u');
      u.appendChild(el('span', 'diat-live-count__n'));
      u.appendChild(el('span', 'diat-live-count__l'));
      box.appendChild(u);
    }
  }

  function countdownPaint(box, start) {
    var left = Math.max(0, Math.ceil((start - Date.now()) / 1000));
    var v = [Math.floor(left / 86400), Math.floor(left % 86400 / 3600), Math.floor(left % 3600 / 60), left % 60];
    var ns = box.querySelectorAll('.diat-live-count__n'), ls = box.querySelectorAll('.diat-live-count__l');
    for (var i = 0; i < 4; i++) {
      ns[i].textContent = (i && v[i] < 10 ? '0' : '') + v[i];
      ls[i].textContent = ' ' + COUNT_UNITS[i][v[i] === 1 ? 0 : 1];
    }
    return left > 0;
  }

  function pill(cls, href, text) {
    var a = el('a', 'diat-live-pill ' + cls, text);
    a.href = href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }

  function actionLinks(ctx, watchLabel) {
    var wrap = el('div', 'diat-live-actions');
    var yt = null;
    if (ctx.watchUrl) yt = pill('diat-live-pill--yt', ctx.watchUrl, '\u25BA ' + watchLabel);
    else if (ctx.youtube) yt = pill('diat-live-pill--yt', ctx.youtube, '\u25BA Watch on YouTube');
    if (yt) wrap.appendChild(yt);
    return wrap;
  }

  function playerFrame(ctx) {
    var f = document.createElement('iframe');
    f.src = 'https://www.youtube.com/embed/' + ctx.id + '?autoplay=1&rel=0&playsinline=1';
    f.title = ctx.title + ' (YouTube video player)';
    f.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    f.setAttribute('allowfullscreen', '');
    f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    return f;
  }

  /* ----------------------------------------------------- the pop-up player */
  var dlg = null, ui = null;

  function ensureDialog() {
    if (dlg) return;
    dlg = el('dialog', 'diat-live-dlg');
    dlg.setAttribute('aria-labelledby', 'diat-live-dlg-title');
    var bar = el('div', 'diat-live-dlg__bar');
    var badge = badgeEl();
    var title = el('h2', 'diat-live-dlg__title');
    title.id = 'diat-live-dlg-title';
    var close = el('button', 'diat-live-dlg__close', '\u00D7');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close the live stream player');
    bar.appendChild(badge.el);
    bar.appendChild(title);
    bar.appendChild(close);
    var video = el('div', 'diat-live-dlg__video');
    var foot = el('div', 'diat-live-dlg__foot');
    dlg.appendChild(bar);
    dlg.appendChild(video);
    dlg.appendChild(foot);
    close.addEventListener('click', function () { dlg.close(); });
    dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });   /* a click on the dark area around the player */
    dlg.addEventListener('close', function () {
      video.textContent = '';                                   /* removing the player stops the sound */
      document.documentElement.classList.remove('diat-live-lock');
    });
    document.body.appendChild(dlg);
    ui = { badge: badge, title: title, video: video, foot: foot };
  }

  function openPlayer(ctx) {
    ensureDialog();
    if (dlg.open) return;
    dlg.className = 'diat-live-dlg diat-live--' + ctx.state;
    ui.badge.txt.textContent = TEXT[ctx.state].badge;
    ui.title.textContent = ctx.title + (ctx.test ? ' (test view)' : '');
    ui.video.textContent = '';
    ui.video.appendChild(playerFrame(ctx));
    ui.foot.textContent = '';
    var g = whenText(ctx);
    if (g) {
      var l = ctx.state === 'replay' ? '' : localLabel(ctx.start);
      ui.foot.appendChild(el('span', 'diat-live-dlg__when', g + (l ? '  (your time: ' + l + ')' : '')));
    }
    ui.foot.appendChild(actionLinks(ctx, 'Open on YouTube'));
    document.documentElement.classList.add('diat-live-lock');
    dlg.showModal();
  }

  /* ------------------------------------------- full-size image modal (speakers card) */
  var imgDlg = null, imgUi = null;

  function ensureImageDialog() {
    if (imgDlg) return;
    imgDlg = el('dialog', 'diat-live-img-dlg');
    imgDlg.setAttribute('aria-labelledby', 'diat-live-img-dlg-title');
    var head = el('div', 'diat-live-img-dlg__head');
    var title = el('h2', 'diat-live-img-dlg__title');
    title.id = 'diat-live-img-dlg-title';
    var close = el('button', 'diat-live-dlg__close', '\u00D7');
    close.type = 'button';
    close.setAttribute('aria-label', 'Close full-size image');
    head.appendChild(title);
    head.appendChild(close);
    var pic = document.createElement('img');
    pic.className = 'diat-live-img-dlg__img';
    pic.draggable = false;
    pic.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    imgDlg.appendChild(head);
    imgDlg.appendChild(pic);
    close.addEventListener('click', function () { imgDlg.close(); });
    imgDlg.addEventListener('click', function (e) { if (e.target === imgDlg) imgDlg.close(); });
    imgDlg.addEventListener('close', function () {
      document.documentElement.classList.remove('diat-live-lock');
    });
    document.body.appendChild(imgDlg);
    imgUi = { title: title, pic: pic };
  }

  function openImageModal(src, caption) {
    if (!CAN_DIALOG) {
      window.open(src, '_blank', 'noopener,noreferrer');
      return;
    }
    ensureImageDialog();
    if (imgDlg.open) return;
    imgUi.title.textContent = caption;
    imgUi.pic.src = src;
    imgUi.pic.alt = caption;
    document.documentElement.classList.add('diat-live-lock');
    imgDlg.showModal();
  }

  /* ---------------------------------------------- the card (home page row) */
  function cardLine(ctx) {
    if (ctx.state === 'soon') return ctx.youtube ? 'Follow us on YouTube' : (whenText(ctx) || 'Stream link coming soon');
    if (ctx.state === 'upcoming') return whenText(ctx) || 'Watch here';
    if (ctx.state === 'live') return 'Watch now';
    return 'Watch the replay';
  }

  function cardView(ctx) {
    var a = el('a', 'updates-feed__card diat-live-card');
    a.href = 'community.html' + (ctx.test ? location.search : '') + '#live-stream';      /* the private test view carries its test settings to the Community page */

    var media = el('div', 'updates-feed__card-media diat-live-media');
    var img = pictureEl(ctx, 280, 210, true, function () { refresh(ctx); });
    var badge = badgeEl();
    var play = el('span', 'diat-live-play', '\u25BA');
    play.setAttribute('aria-hidden', 'true');
    media.appendChild(img);
    media.appendChild(badge.el);
    media.appendChild(play);
    var cat = el('span', 'updates-feed__category', 'Live Stream');
    var title = el('h3', 'updates-feed__card-title');
    var line = el('span', 'updates-feed__date diat-live-when');
    a.appendChild(media);
    a.appendChild(cat);
    a.appendChild(title);
    a.appendChild(line);

    return {
      el: a,
      update: function () {
        a.className = 'updates-feed__card diat-live-card diat-live--' + ctx.state;
        setPicture(img, ctx);
        cat.textContent = ctx.test ? 'Test view' : 'Live Stream';
        badge.txt.textContent = TEXT[ctx.state].badge;
        title.textContent = ctx.title;
        line.textContent = cardLine(ctx);
      }
    };
  }

  /* The live card goes first in the row and the programme card right after it. Either one can be missing. */
  function mountRow(row, ctx, prog) {
    var lead = [], view = null;
    if (ctx) {
      view = cardView(ctx);
      ctx.views.push(view);
      view.update();
      lead.push(view.el);
    }
    if (prog) lead.push(programmeCard(prog));
    var touched = false;                                              /* the visitor has scrolled the row themselves */
    ['touchstart', 'wheel', 'pointerdown', 'keydown'].forEach(function (name) {
      row.addEventListener(name, function () { touched = true; }, { passive: true });
    });
    /* With cards put in front, the browser keeps the old first card in view by scrolling the row
       sideways, and that would hide them. So the row goes back to its start. */
    function toStart() { if (!touched) row.scrollLeft = 0; }
    var first = true;
    function inPlace() {
      for (var i = 0; i < lead.length; i++) if (row.children[i] !== lead[i]) return false;
      return true;
    }
    function place() {
      if (row.querySelector('.updates-feed__loading')) return;        /* the row is still waiting for its own cards */
      if (inPlace()) return;
      for (var i = lead.length - 1; i >= 0; i--) row.insertBefore(lead[i], row.firstChild);
      if (first) {
        first = false;
        if (view && location.hash === '#live-card') land(view.el);    /* a link to index.html#live-card lands on the card */
      }
      /* the row centres itself only while nothing needs scrolling; more cards can change that */
      row.classList.toggle('is-centered', !(row.scrollWidth > row.clientWidth + 4));
      toStart();
      if (window.requestAnimationFrame) window.requestAnimationFrame(toStart);
      setTimeout(toStart, 400);
    }
    /* The row's own script rebuilds the row when its cards arrive (and empties it if they fail),
       so our cards are put back at the front whenever that happens. */
    if ('MutationObserver' in window) new MutationObserver(place).observe(row, { childList: true });
    place();
  }

  /* ------------------------------------------------- the anniversary programme */
  function plain(v) { return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : ''; }

  /* diat-programme.json -> events grouped by month ("January 2027" -> JAN / 2027); null when there is nothing to show */
  function makeProgramme(cfg) {
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg) || cfg.active === false || !Array.isArray(cfg.items)) return null;
    var groups = [], count = 0, last = null;
    for (var i = 0; i < cfg.items.length; i++) {
      var it = cfg.items[i];
      if (!it || typeof it !== 'object') continue;
      var name = plain(it.name);
      if (!name) continue;
      var when = plain(it.when);
      if (!last || last.when !== when) {
        var m = when.match(/^([A-Za-z]{3})[A-Za-z]*\.?\s+(\d{4})$/);
        last = { when: when, mon: '', year: '', short: '', items: [] };
        if (m) {
          last.mon = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase();
          last.year = m[2];
          last.short = last.mon + ' ' + last.year;
        }
        groups.push(last);
      }
      last.items.push({ name: name, detail: plain(it.detail) });
      count++;
    }
    if (!count) return null;
    return { title: plain(cfg.title) || 'Anniversary Programme', eyebrow: plain(cfg.eyebrow), note: plain(cfg.note), groups: groups, count: count };
  }

  /* "8 events, Dec 2026 to Apr 2027" */
  function countText(p) {
    var n = p.count + (p.count === 1 ? ' event' : ' events');
    var a = p.groups[0].short, b = p.groups[p.groups.length - 1].short;
    if (a && b && a !== b) return n + ', ' + a + ' to ' + b;
    return a ? n + ', ' + a : n;
  }

  /* the card in the What's Trending row: a short summary, and a link to the full programme on the Community page */
  function programmeCard(p) {
    var a = el('a', 'updates-feed__card diat-prog-card');
    a.href = 'community.html#anniversary-programme';
    var media = el('div', 'updates-feed__card-media diat-prog-media');
    media.setAttribute('aria-hidden', 'true');
    media.appendChild(el('span', 'diat-prog-media__eyebrow', 'DIAT@50'));
    media.appendChild(el('span', 'diat-prog-media__num', '50'));
    var months = [];
    for (var i = 0; i < p.groups.length && months.length < 6; i++) if (p.groups[i].mon) months.push(p.groups[i].mon);
    if (months.length) {
      var track = el('span', 'diat-prog-track');
      var line = el('i', 'diat-prog-track__line');
      line.style.left = (50 / months.length) + '%';
      line.style.right = (50 / months.length) + '%';
      track.appendChild(line);
      for (var j = 0; j < months.length; j++) {
        var m = el('span', 'diat-prog-track__m');
        m.appendChild(el('i', 'diat-prog-track__dot'));
        m.appendChild(el('span', '', months[j].toUpperCase()));
        track.appendChild(m);
      }
      media.appendChild(track);
    }
    a.appendChild(media);
    a.appendChild(el('span', 'updates-feed__category', 'Programme'));
    a.appendChild(el('h3', 'updates-feed__card-title', p.title));
    a.appendChild(el('span', 'updates-feed__date', countText(p)));
    return a;
  }

  /* the panel on the Community page: one row per month, with that month's events beside it */
  function programmePanel(p, bare) {
    var box = el('section', 'diat-prog' + (bare ? ' diat-prog--bare' : ''));
    box.id = 'anniversary-programme';
    box.setAttribute('aria-labelledby', 'diat-prog-h');
    var head = el('div', 'diat-prog__head');
    if (p.eyebrow) head.appendChild(el('span', 'diat-prog__eyebrow', p.eyebrow));
    var h3 = el('h3', 'diat-prog__title', p.title);
    h3.id = 'diat-prog-h';
    head.appendChild(h3);
    box.appendChild(head);
    var list = el('ol', 'diat-prog__list');
    for (var i = 0; i < p.groups.length; i++) {
      var g = p.groups[i];
      var li = el('li', 'diat-prog__group');
      var chip = el('span', 'diat-prog__when');
      if (g.mon) {
        chip.appendChild(el('span', 'diat-prog__mon', g.mon));
        chip.appendChild(el('span', 'diat-prog__yr', g.year));
      } else {
        chip.textContent = g.when;
      }
      var items = el('div', 'diat-prog__items');
      for (var k = 0; k < g.items.length; k++) {
        var item = el('div', 'diat-prog__item');
        item.appendChild(el('span', 'diat-prog__name', g.items[k].name));
        if (g.items[k].detail) item.appendChild(el('span', 'diat-prog__detail', g.items[k].detail));
        items.appendChild(item);
      }
      li.appendChild(chip);
      li.appendChild(items);
      list.appendChild(li);
    }
    box.appendChild(list);
    if (p.note) box.appendChild(el('p', 'diat-prog__note', p.note));
    return box;
  }

  function speakersCard(ctx) {
    var fig = el('figure', 'diat-live-speakers');
    var btn = el('button', 'diat-live-speakers__card');
    btn.type = 'button';
    btn.setAttribute('aria-label', 'View full size: ' + ctx.speakersCaption);
    var img = document.createElement('img');
    img.className = 'diat-live-speakers__img';
    img.src = ctx.speakersImage;
    img.alt = ctx.speakersCaption;
    img.loading = 'lazy';
    img.draggable = false;
    img.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    btn.addEventListener('click', function () {
      openImageModal(ctx.speakersImage, ctx.speakersCaption);
    });
    btn.appendChild(img);
    fig.appendChild(btn);
    fig.appendChild(el('figcaption', 'diat-live-speakers__caption', ctx.speakersCaption));
    return fig;
  }

  /* ------------------------------------- the section (Community page) */
  function bandView(ctx, prog) {
    var sec = el('section', 'dept-section dept-section--earth diat-live-band');
    if (ctx) sec.id = 'live-stream';
    sec.setAttribute('aria-labelledby', 'diat-live-band-h');
    var wrap = el('div', 'container');
    var head = el('header', 'dept-section__header');
    var eyebrow = el('span', 'dept-section__eyebrow');
    var h2 = el('h2', 'dept-section__title');
    h2.id = 'diat-live-band-h';
    var rule = el('div', 'dept-section__rule');
    rule.setAttribute('aria-hidden', 'true');
    head.appendChild(h2);
    head.appendChild(eyebrow);
    head.appendChild(rule);
    wrap.appendChild(head);

    var grid = el('div', 'diat-live-grid');
    var img, badge, ctaTxt, poster, when, local, note;
    if (ctx) {
      var main = el('div', 'diat-live-main');
      var stage = el('div', 'diat-live-stage');
      poster = ctx.id ? el('a', 'diat-live-poster') : el('div', 'diat-live-poster');
      if (ctx.id) { poster.href = ctx.watchUrl; poster.target = '_blank'; poster.rel = 'noopener noreferrer'; }
      img = pictureEl(ctx, 0, 0, false, function () { refresh(ctx); });
      badge = badgeEl();
      var cta = el('span', 'diat-live-cta');
      cta.appendChild(el('span', '', '\u25BA'));
      ctaTxt = el('span');
      cta.appendChild(ctaTxt);
      poster.appendChild(img);
      poster.appendChild(badge.el);
      poster.appendChild(cta);
      stage.appendChild(poster);

      var meta = el('div', 'diat-live-meta');
      when = el('p', 'diat-live-when diat-live-when--band');
      local = el('p', 'diat-live-local');
      note = el('p', 'diat-live-note');
      meta.appendChild(when);
      meta.appendChild(local);
      meta.appendChild(note);
      meta.appendChild(actionLinks(ctx, 'Watch on YouTube'));

      main.appendChild(stage);
      main.appendChild(meta);
      grid.appendChild(main);
      if (ctx.speakersImage) grid.appendChild(speakersCard(ctx));

      if (ctx.id) {
        poster.addEventListener('click', function (e) {
          if (!plainClick(e)) return;
          e.preventDefault();
          var f = playerFrame(ctx);                      /* the player takes the place of the poster, right on the page */
          stage.textContent = '';
          stage.appendChild(f);
          f.focus();
        });
      }
    }
    var panel = prog ? programmePanel(prog, !ctx) : null;
    if (panel) grid.appendChild(panel);
    wrap.appendChild(grid);
    sec.appendChild(wrap);

    var tick = null;
    var view = {
      el: sec,
      title: h2,
      panel: panel,
      update: function () {
        if (!ctx) {                                      /* the live stream is switched off: the programme stands alone */
          eyebrow.textContent = prog.eyebrow;
          h2.textContent = prog.title;
          return;
        }
        var s = ctx.state, T = TEXT[s];
        sec.className = 'dept-section dept-section--earth diat-live-band diat-live--' + s;
        clearTimeout(tick);
        tick = null;
        var cd = (s === 'soon' || s === 'upcoming') && ctx.start != null && ctx.start > Date.now();      /* before the start time, the line above the title is the countdown */
        var cdSoon = cd && s === 'soon';                                            /* no video yet: the countdown also takes the place of the "Coming soon" badge and the date line */
        if (cd) {
          countdownBuild(eyebrow);
          var step = function () {
            if (!countdownPaint(eyebrow, ctx.start)) { tick = null; refresh(ctx); return; }
            var r = (ctx.start - Date.now()) % 1000;
            tick = setTimeout(step, (r <= 0 ? 1000 : r) + 20);
          };
          step();
        } else {
          eyebrow.classList.remove('diat-live-count');
          eyebrow.removeAttribute('role');
          eyebrow.textContent = T.eyebrow + (ctx.test ? ' - test view' : '');
        }
        h2.textContent = ctx.title;
        setPicture(img, ctx);
        badge.txt.textContent = T.badge;
        badge.el.style.display = cdSoon ? 'none' : '';
        ctaTxt.textContent = T.cta;
        if (ctx.id) poster.setAttribute('aria-label', T.cta + ': ' + ctx.title);
        when.textContent = cdSoon ? '' : whenText(ctx);                  /* the poster and the countdown already say it */
        local.textContent = (!cdSoon && s !== 'replay' && ctx.start != null && localLabel(ctx.start)) ? 'Your time: ' + localLabel(ctx.start) : '';
        note.textContent = ctx.test ? 'Test view: only you can see this. Nothing has been changed on the site.' : (ctx.note || T.note);
      }
    };
    return view;
  }

  function mountBand(slot, ctx, prog) {
    var view = bandView(ctx, prog);
    if (ctx) ctx.views.push(view);
    view.update();
    slot.appendChild(view.el);
    if (view.panel && location.hash === '#anniversary-programme') land(view.panel);
    else if (ctx && location.hash === '#live-stream') land(view.title);
  }


  /* A shared link to community.html#live-stream (or index.html#live-card) should land on the section
     (or card). The browser cannot do it alone (it is built after the page starts), the page's own
     script scrolls back to the top when loading ends, and the site's smooth scrolling lets that look
     like a twitch. So for this short landing time every jump is instant, we jump again just after
     loading ends, and we stop at the first touch of the page. */
  function land(el) {
    var st = document.documentElement.style;
    var was = st.getPropertyValue('scroll-behavior'), pri = st.getPropertyPriority('scroll-behavior');
    var done = false;
    var finish = function () {
      if (done) return;
      done = true;
      if (was) st.setProperty('scroll-behavior', was, pri); else st.removeProperty('scroll-behavior');
      if (!document.documentElement.getAttribute('style')) document.documentElement.removeAttribute('style');   /* leave the page element exactly as we found it */
    };
    var jump = function () {
      if (done) return;
      try { el.scrollIntoView(true); } catch (e) { /* very old browser: stay where we are */ }
    };
    var again = function () { jump(); setTimeout(jump, 150); setTimeout(function () { jump(); finish(); }, 500); };
    st.setProperty('scroll-behavior', 'auto', 'important');      /* instant, whatever the site's CSS says; put back by finish() */
    ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach(function (name) {
      window.addEventListener(name, finish, { passive: true, once: true });
    });
    jump();
    if (document.readyState === 'complete') again(); else window.addEventListener('load', again);
    setTimeout(finish, 20000);                                   /* safety net: never leave smooth scrolling switched off */
  }

  /* ----------------------------------------------- keeping the badge right */
  var timer = null;

  function schedule(ctx) {
    clearTimeout(timer);
    if (!ctx.id || ctx.start == null || ctx.forced !== 'auto') return;
    var now = Date.now(), next = null;
    if (now < ctx.start) next = ctx.start;
    else if (now < endOf(ctx)) next = endOf(ctx);
    if (next == null || next - now > LOOKAHEAD_MS) return;
    timer = setTimeout(function () { refresh(ctx); }, Math.max(next - now, 1000) + 500);
  }

  function refresh(ctx) {
    ctx.state = stateOf(ctx, Date.now());
    for (var i = 0; i < ctx.views.length; i++) ctx.views[i].update();
    schedule(ctx);
  }

  /* ----------------------------------------------------------------- start */
  /* A private test view: index.html?live_test=<YouTube link or code>&live_state=live|upcoming|replay|soon
     shows that video in the card and the section for the person who opened that address, and nobody else.
     Everything else still comes from diat-live.json. Nothing is saved and nothing is counted. */
  function testRequest() {
    try {
      var q = new URLSearchParams(location.search);
      var id = videoId(q.get('live_test') || '');
      if (!id) return null;
      var st = String(q.get('live_state') || 'live').toLowerCase();
      return { id: id, state: ['soon', 'upcoming', 'live', 'replay'].indexOf(st) < 0 ? 'live' : st };
    } catch (e) { return null; }
  }

  /* the live stream settings (diat-live.json) -> the working notes for the card and the section, or null when it is off */
  function liveCtx(cfg) {
    if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) return null;
    var t = testRequest();
    if (t) {
      var c = {}, k;
      for (k in cfg) if (Object.prototype.hasOwnProperty.call(cfg, k)) c[k] = cfg[k];
      c.active = true;
      c.video_id = t.id;
      c.status = t.state;
      cfg = c;
    }
    if (cfg.active === false) return null;
    var ctx = makeCtx(cfg);
    ctx.test = !!t;
    return ctx;
  }

  function init(cfg, programmeCfg) {
    var ctx = liveCtx(cfg);
    var prog = makeProgramme(programmeCfg);
    if (!ctx && !prog) return;
    injectCss();
    var row = document.getElementById('updates-feed-layout');
    var slot = document.getElementById('diat-live-slot');
    if (ctx) ctx.state = stateOf(ctx, Date.now());
    if (row) mountRow(row, ctx, prog);
    if (slot) mountBand(slot, ctx, prog);
    if (ctx) refresh(ctx);
  }

  function load(url) {
    return fetch(url, { cache: 'no-cache' }).then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
  }

  /* ------------------------------------------ Community page: stories in date order
     The stories on community.html are separate blocks in the page file. Each one is matched to its entry in diat-updates.json
     (the entry's story_url ends in #the-block's-id), and the blocks are then shown newest first, the same way the Home page
     row is sorted (pinned first, then by date). A story added later with an older date therefore slots into the right place,
     wherever it was pasted in the file. A block with no matching dated entry keeps the place it has in the file.
     Nothing is moved or reloaded: when the order needs changing the blocks are re-ordered on screen only. */
  function storyKey(item) {
    var t = Date.parse(item && item.date);
    return isNaN(t) ? null : t;
  }

  function orderStories(items) {
    var main = document.getElementById('main-content');
    if (!main || !Array.isArray(items)) return;
    var info = {}, i;
    for (i = 0; i < items.length; i++) {
      var it = items[i], url = it && typeof it.story_url === 'string' ? it.story_url : '';
      var h = url.indexOf('#');
      if (h < 0 || !/(^|\/)community\.html$/.test(url.slice(0, h)) && url.slice(0, h) !== '') continue;
      var id = url.slice(h + 1), key = storyKey(it);
      if (id && key !== null && !info[id]) info[id] = { key: key, pinned: !!it.pinned, at: i };
    }
    var kids = main.children, slots = [], blocks = [];
    for (i = 0; i < kids.length; i++) {
      if (kids[i].tagName === 'SECTION' && kids[i].id && info[kids[i].id]) { slots.push(i); blocks.push(kids[i]); }
    }
    if (blocks.length < 2) return;
    var sorted = blocks.slice().sort(function (a, b) {
      var x = info[a.id], y = info[b.id];
      if (x.pinned !== y.pinned) return x.pinned ? -1 : 1;
      return (y.key - x.key) || (blocks.indexOf(a) - blocks.indexOf(b));      /* same date: the order in the page file */
    });
    var same = true;
    for (i = 0; i < blocks.length; i++) if (sorted[i] !== blocks[i]) same = false;
    if (same) return;                                                 /* already in date order: leave the page exactly as it is */
    main.style.display = 'flex';
    main.style.flexDirection = 'column';
    for (i = 0; i < kids.length; i++) kids[i].style.order = String(i);
    for (i = 0; i < sorted.length; i++) sorted[i].style.order = String(slots[i]);
    var target = null;
    try { target = location.hash.length > 1 ? document.getElementById(decodeURIComponent(location.hash.slice(1))) : null; } catch (e) { /* a badly written link: nothing to jump to */ }
    if (target && info[target.id]) land(target);                      /* a link to one story: go to where that story is now */
  }

  function boot() {
    if (!document.getElementById('updates-feed-layout') && !document.getElementById('diat-live-slot')) return;
    if (document.getElementById('diat-live-slot')) {
      try {
        load(UPDATES_URL).then(orderStories).catch(function (err) {
          if (window.console && console.warn) console.warn('DIAT stories: could not put them in date order (' + err + ')');
        });
      } catch (e) { /* an old browser without fetch: the stories stay in the order of the page file */ }
    }
    function warn(what) {
      return function (err) {
        if (window.console && console.warn) console.warn('DIAT live stream: ' + what + ' could not be used (' + err + ')');
        return null;
      };
    }
    try {
      Promise.all([load(CONFIG_URL).catch(warn(CONFIG_URL)), load(PROGRAMME_URL).catch(warn(PROGRAMME_URL))])
        .then(function (r) { init(r[0], r[1]); })
        .catch(warn('the page'));
    } catch (e) { /* an old browser without fetch: no live card, nothing else affected */ }
  }


  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
