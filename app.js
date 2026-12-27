(function () {
  'use strict';

  /* ============================================================
   * 数据与常量
   * ============================================================ */
  var DATA = window.KY_DATA;
  var QS = DATA.questions;
  var PS = DATA.papers;
  var Q = new Map(QS.map(function (q) { return [q.id, q]; }));
  var P = new Map(PS.map(function (p) { return [p.id, p]; }));
  var SUBJ = {};
  DATA.subjects.forEach(function (s) { SUBJ[s.id] = s; });

  var SUBJ_IDS = ['math1', 'math2', 'math3'];
  var TYPE_NAME = { choice: '选择', blank: '填空', calculation: '解答' };
  var TYPE_FULL = { choice: '选择题', blank: '填空题', calculation: '解答题' };
  var LETTERS = 'ABCD';
  var STORE = 'ky-study-v1';
  var SUBJ_KEY = 'ky-subject-v1';
  var QUIZ_KEY = 'ky-quiz-v1';
  var MACROS = { '\\dd': '\\,\\mathrm{d}', '\\blank': '\\underline{\\qquad}', '\\oiint': '\\mathop{\\iint}' };

  var APP = document.getElementById('app');
  var toastTimer = null;

  /* ============================================================
   * 基础工具
   * ============================================================ */
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function rich(text) {
    if (text == null) return '';
    var s = String(text);
    var parts = s.split(/(\$\$[\s\S]+?\$\$|\$[^$]+?\$)/g);
    return parts.map(function (p) {
      if (p.length > 4 && p.slice(0, 2) === '$$' && p.slice(-2) === '$$') {
        var inner = p.slice(2, -2);
        try {
          return '<span class="math-block">' + katex.renderToString(inner, { displayMode: true, throwOnError: false, macros: MACROS, strict: 'ignore' }) + '</span>';
        } catch (e) { return '<code>' + esc(p) + '</code>'; }
      }
      if (p.length > 2 && p.charAt(0) === '$' && p.charAt(p.length - 1) === '$') {
        var inl = p.slice(1, -1);
        try {
          return katex.renderToString(inl, { throwOnError: false, macros: MACROS, strict: 'ignore' });
        } catch (e) { return '<code>' + esc(p) + '</code>'; }
      }
      return esc(p).replace(/\n/g, '<br>');
    }).join('');
  }

  var TEX_SYM = {
    alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', epsilon: 'ε', varepsilon: 'ε', zeta: 'ζ', eta: 'η',
    theta: 'θ', vartheta: 'ϑ', iota: 'ι', kappa: 'κ', lambda: 'λ', mu: 'μ', nu: 'ν', xi: 'ξ', pi: 'π', rho: 'ρ',
    sigma: 'σ', tau: 'τ', upsilon: 'υ', phi: 'φ', varphi: 'φ', chi: 'χ', psi: 'ψ', omega: 'ω',
    Gamma: 'Γ', Delta: 'Δ', Theta: 'Θ', Lambda: 'Λ', Xi: 'Ξ', Pi: 'Π', Sigma: 'Σ', Phi: 'Φ', Psi: 'Ψ', Omega: 'Ω',
    times: '×', cdot: '·', cdots: '…', ldots: '…', dots: '…', vdots: '⋮', ddots: '⋱',
    le: '≤', leq: '≤', ge: '≥', geq: '≥', ne: '≠', neq: '≠', approx: '≈', equiv: '≡', sim: '∼', propto: '∝', ll: '≪', gg: '≫',
    to: '→', rightarrow: '→', leftarrow: '←', Rightarrow: '⇒', Leftarrow: '⇐', leftrightarrow: '↔', Leftrightarrow: '⇔', mapsto: '↦',
    in: '∈', notin: '∉', ni: '∋', subset: '⊂', subseteq: '⊆', supset: '⊃', supseteq: '⊇', cup: '∪', cap: '∩', emptyset: '∅', varnothing: '∅',
    infty: '∞', partial: '∂', nabla: '∇', forall: '∀', exists: '∃', pm: '±', mp: '∓', angle: '∠', perp: '⊥', parallel: '∥', triangle: '△', prime: '′',
    langle: '⟨', rangle: '⟩', lvert: '|', rvert: '|', vert: '|', mid: '|', lbrace: '{', rbrace: '}', quad: ' ', qquad: ' ',
    displaystyle: '', textstyle: '', limits: '', nolimits: '', left: '', right: '', middle: '',
    big: '', Big: '', bigg: '', Bigg: '', bigl: '', bigr: '', Bigl: '', Bigr: '', biggl: '', biggr: ''
  };
  var TEX_OP = {
    sin: 'sin', cos: 'cos', tan: 'tan', cot: 'cot', sec: 'sec', csc: 'csc', arcsin: 'arcsin', arccos: 'arccos', arctan: 'arctan',
    sinh: 'sinh', cosh: 'cosh', tanh: 'tanh', ln: 'ln', log: 'log', lg: 'lg', exp: 'exp', lim: 'lim',
    max: 'max', min: 'min', sup: 'sup', inf: 'inf', det: 'det', dim: 'dim', ker: 'ker', deg: 'deg', gcd: 'gcd'
  };
  var TEX_BIG = { int: '∫', iint: '∬', iiint: '∭', oint: '∮', oiint: '∮', sum: 'Σ', prod: 'Π' };

  // 把题干里的 LaTeX 压缩成适合列表预览的纯文本（正式展示仍走 KaTeX）
  function plain(text) {
    if (!text) return '';
    var s = String(text);
    s = s.replace(/\$\$?/g, ' ');
    s = s.replace(/\\\\/g, ' ');
    s = s.replace(/\\[ ,;:!]/g, ' ');
    s = s.replace(/\\(?:begin|end)\s*\{[^{}]*\}/g, ' ');
    for (var k = 0; k < 3; k++) {
      s = s.replace(/\\[dt]?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, '($1)/($2)');
      s = s.replace(/\\sqrt\s*(?:\[([^\]]*)\])?\s*\{([^{}]*)\}/g, function (m, n, a) { return (n ? n + '√' : '√') + '(' + a + ')'; });
    }
    s = s.replace(/\\[dt]?frac\s*([0-9a-zA-Z])\s*([0-9a-zA-Z])/g, '($1)/($2)');
    s = s.replace(/\\left|\\right|\\[dbt]?frac/g, function (m) { return m === '\\frac' || m === '\\dfrac' || m === '\\tfrac' ? m : ''; });
    s = s.replace(/\\[a-zA-Z]+\s*\{([^{}]*)\}/g, '$1');   // \mathrm{d}、\text{...} 等取花括号内容
    s = s.replace(/\^\{([^{}]*)\}/g, '^($1)').replace(/_\{([^{}]*)\}/g, '_($1)');
    s = s.replace(/\\([a-zA-Z]+)/g, function (m, c) {
      if (TEX_BIG[c]) return TEX_BIG[c];
      if (TEX_OP[c]) return ' ' + TEX_OP[c] + ' ';
      if (TEX_SYM[c] !== undefined) return TEX_SYM[c];
      return '';
    });
    return s
      .replace(/\\/g, ' ')
      .replace(/[{}]/g, '')
      .replace(/&/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/\s*([，。；：、！？）】》])/g, '$1')
      .replace(/\s+\./g, '.')
      .trim();
  }

  function snippet(text, n) {
    var s = plain(text);
    return s.length > n ? s.slice(0, n) + '…' : s;
  }

  function pad2(n) { return String(n).padStart(2, '0'); }
  function dayKey(ts) { var d = new Date(ts); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function fmtTime(ts) { var d = new Date(ts); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function shuffle(a) {
    var r = a.slice();
    for (var i = r.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = r[i]; r[i] = r[j]; r[j] = t; }
    return r;
  }
  function toast(msg) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-on'); }, 1900);
  }

  /* ============================================================
   * 本地状态
   * ============================================================ */
  function fresh() { return { wrong: {}, done: {}, log: [], sessions: [], goal: 10 }; }
  var S = (function () {
    try {
      var o = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (!o || typeof o !== 'object') return fresh();
      var f = fresh();
      return { wrong: o.wrong || f.wrong, done: o.done || f.done, log: o.log || f.log, sessions: o.sessions || f.sessions, goal: o.goal || f.goal };
    } catch (e) { return fresh(); }
  })();
  function save() {
    try {
      S.log = S.log.slice(-400);
      S.sessions = S.sessions.slice(-60);
      localStorage.setItem(STORE, JSON.stringify(S));
    } catch (e) { /* ignore */ }
  }

  var subject = (function () {
    try { var s = localStorage.getItem(SUBJ_KEY); return SUBJ_IDS.indexOf(s) >= 0 ? s : 'math1'; } catch (e) { return 'math1'; }
  })();

  var quiz = (function () {
    try { return JSON.parse(sessionStorage.getItem(QUIZ_KEY) || 'null'); } catch (e) { return null; }
  })();
  function saveQuiz() {
    try { if (quiz) sessionStorage.setItem(QUIZ_KEY, JSON.stringify(quiz)); else sessionStorage.removeItem(QUIZ_KEY); } catch (e) { /* ignore */ }
  }

  /* ============================================================
   * 数据索引
   * ============================================================ */
  var bySubj = {};
  SUBJ_IDS.forEach(function (sid) { bySubj[sid] = []; });
  QS.forEach(function (q) { if (bySubj[q.subjectId]) bySubj[q.subjectId].push(q); });
  var papersBySubj = {};
  SUBJ_IDS.forEach(function (sid) { papersBySubj[sid] = []; });
  PS.forEach(function (p) { if (papersBySubj[p.subjectId]) papersBySubj[p.subjectId].push(p); });

  function subjName(sid) { return SUBJ[sid] ? SUBJ[sid].name : ''; }
  function qRankInPaper(qid) {
    var q = Q.get(qid);
    if (!q) return '';
    var p = P.get(q.paperId);
    if (!p) return '';
    var it = p.items.filter(function (x) { return x.qid === qid; })[0];
    return it ? it.number : '';
  }
  function srcLabel(q) {
    var p = P.get(q.paperId);
    if (!p) return '';
    var n = qRankInPaper(q.id);
    return (p.stage === '真题' ? p.year + ' 年真题' : p.series + ' · ' + p.short) + ' 第 ' + n + ' 题';
  }
  function yearLabel(q) { return q.year + ' 年' + (q.stage === '模拟' ? '模拟' : '真题'); }

  function todayLogCount() {
    var k = dayKey(Date.now());
    return S.log.filter(function (l) { return dayKey(l.ts) === k; }).length;
  }
  function subjLog(sid) {
    return S.log.filter(function (l) { var q = Q.get(l.qid); return q && q.subjectId === sid; });
  }
  function wrongIds(sid) {
    return Object.keys(S.wrong).filter(function (id) { var q = Q.get(id); return q && (!sid || q.subjectId === sid); })
      .sort(function (a, b) { return (S.wrong[b].ts || 0) - (S.wrong[a].ts || 0); });
  }
  function paperProgress(pid) {
    var d = S.done[pid] || {};
    var p = P.get(pid);
    var total = p ? p.items.length : 0;
    var done = 0, ok = 0;
    p && p.items.forEach(function (it) { if (d[it.qid] !== undefined) { done++; if (d[it.qid]) ok++; } });
    return { done: done, ok: ok, total: total };
  }

  /* ============================================================
   * 记录作答
   * ============================================================ */
  function record(q, ok, mode) {
    var now = Date.now();
    if (ok === false) {
      var w = S.wrong[q.id] || { n: 0, ts: 0 };
      S.wrong[q.id] = { n: (w.n || 0) + 1, ts: now };
    } else if (ok === true && mode === 'mistake') {
      delete S.wrong[q.id];
    }
    S.log.push({ ts: now, qid: q.id, ok: ok, mode: mode });
    if (quiz && quiz.mode === 'paper' && quiz.paperId) {
      S.done[quiz.paperId] = S.done[quiz.paperId] || {};
      S.done[quiz.paperId][q.id] = ok ? 1 : 0;
    }
    save();
  }

  /* ============================================================
   * 路由
   * ============================================================ */
  function getRoute() {
    var h = (location.hash || '#/home').replace(/^#\/?/, '');
    var qi = h.indexOf('?');
    var pathPart = qi >= 0 ? h.slice(0, qi) : h;
    var queryPart = qi >= 0 ? h.slice(qi + 1) : '';
    var seg = pathPart.split('/').filter(Boolean).map(function (s) { try { return decodeURIComponent(s); } catch (e) { return s; } });
    var query = {};
    (queryPart ? queryPart.split('&') : []).forEach(function (kv) {
      var p = kv.split('=');
      if (p[0]) query[decodeURIComponent(p[0])] = decodeURIComponent((p[1] || '').replace(/\+/g, ' '));
    });
    return { seg: seg, query: query };
  }

  var NAV_MAP = { home: 'home', papers: 'papers', paper: 'papers', bank: 'bank', q: 'bank', practice: 'practice', quiz: 'practice', mistakes: 'mistakes', records: 'records' };

  function setNav(routeKey) {
    document.querySelectorAll('#main-nav a').forEach(function (a) {
      a.classList.toggle('is-on', a.getAttribute('data-nav') === routeKey);
    });
    document.querySelectorAll('#subject-switch button').forEach(function (b) {
      var on = b.getAttribute('data-subject') === subject;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var badge = document.getElementById('mistake-badge');
    var n = wrongIds(subject).length;
    badge.hidden = !n;
    badge.textContent = n > 99 ? '99+' : n;
    document.getElementById('today-count').textContent = todayLogCount();
  }

  function render(scrollTop) {
    var r = getRoute();
    var head = r.seg[0] || 'home';
    var html = '';
    switch (head) {
      case 'home': html = viewHome(); break;
      case 'papers': html = viewPapers(); break;
      case 'paper': html = viewPaper(r.seg[1]); break;
      case 'bank': html = viewBank(); break;
      case 'q': html = viewQuestion(r.seg[1], r.query); break;
      case 'practice': html = viewPractice(r.query); break;
      case 'quiz': html = viewQuiz(); break;
      case 'mistakes': html = viewMistakes(); break;
      case 'records': html = viewRecords(); break;
      default: html = '<div class="empty"><b>页面不存在</b><a href="#/home">返回首页</a></div>';
    }
    APP.innerHTML = html;
    setNav(NAV_MAP[head] || 'home');
    if (scrollTop) window.scrollTo(0, 0);
    if (head === 'bank') bindBankEvents();
    if (head === 'records') bindRecordsEvents();
    if (head === 'quiz') bindQuizKeys();
  }

  /* ============================================================
   * 通用片段
   * ============================================================ */
  function chips(q) {
    return '<span class="chip">' + TYPE_NAME[q.type] + '</span>' +
      '<span class="chip gray">' + esc(q.topic) + '</span>' +
      '<span class="chip gray">' + q.year + ' ' + (q.stage === '模拟' ? '模拟' : '真题') + '</span>';
  }

  function qImages(list) {
    if (!list || !list.length) return '';
    return list.map(function (im) { return '<img class="q-img" loading="lazy" src="' + esc(im.src) + '" alt="题目配图">'; }).join('');
  }

  function qBody(q, opt) {
    opt = opt || {};
    var h = '<div class="q-text">' + rich(q.question) + '</div>' + qImages(q.images);
    if (q.type === 'choice' && q.options && q.options.length) {
      h += '<div class="opts">';
      q.options.forEach(function (o, i) {
        var cls = 'opt';
        var show = opt.revealed;
        if (show) {
          if (LETTERS[i] === q.answer) cls += ' is-right';
          if (opt.pick === i && LETTERS[i] !== q.answer) cls += ' is-wrong';
        } else if (opt.pick === i) {
          cls += ' is-pick';
        }
        var clickable = opt.clickable ? ' data-act="pick-opt" data-i="' + i + '" role="button" tabindex="0"' : '';
        h += '<div class="' + cls + '"' + clickable + '><span class="key">' + LETTERS[i] + '</span><span class="val">' + rich(o) + '</span></div>';
      });
      h += '</div>';
    }
    return h;
  }

  function answerBlock(q, showImages) {
    var lbl = q.type === 'choice' ? '正确答案：' + q.answer : '参考答案';
    var ansText = q.type === 'choice' ? '选 ' + q.answer : (q.answer === '见解析' ? '见下方解析' : rich(q.answer));
    var h = '<div class="answer-box"><h4>' + lbl + '</h4><div class="ans-main">' + ansText + '</div>';
    if (showImages !== false) h += qImages(q.answerImages);
    h += '</div>';
    return h;
  }

  function explBlock(q) {
    if (!q.explanation) return '';
    return '<div class="expl"><h4>解析</h4><div class="expl-body">' + rich(q.explanation) + '</div></div>';
  }

  /* ============================================================
   * 首页
   * ============================================================ */
  function viewHome() {
    var s = SUBJ[subject];
    var qs = bySubj[subject];
    var ps = papersBySubj[subject];
    var logs = subjLog(subject);
    var okN = logs.filter(function (l) { return l.ok === true; }).length;
    var rate = logs.length ? Math.round(okN / logs.length * 100) : 0;
    var paper2027 = P.get(subject + '-2027');
    var resume = quiz && !quiz.finished && quiz.list && quiz.list.length && quiz.idx < quiz.list.length;

    var h = '<section class="hero">' +
      '<div>' +
      '<div class="hero-tags"><span>' + esc(s.name) + '</span><span>2010—2027 真题</span><span>2027 三科新题已收录</span></div>' +
      '<h1>把每一道真题，练成考场上的得分点</h1>' +
      '<p>' + esc(s.desc) + '。当前科目共收录 ' + qs.length + ' 道题、' + ps.length + ' 套卷（历年真题 18 套 + 模拟卷 12 套），按考点、题型筛选练习，自动整理错题与学习记录。</p>' +
      '<div class="btn-row">' +
      (paper2027 ? '<button type="button" class="btn btn-primary" data-act="start-paper" data-id="' + paper2027.id + '">做 2027 年' + esc(s.name) + '真题</button>' : '') +
      (resume ? '<button type="button" class="btn" data-act="resume-quiz">继续上次练习（' + (quiz.idx + 1) + '/' + quiz.list.length + '）</button>' : '') +
      '<button type="button" class="btn" data-act="today-random">随机练 5 题</button>' +
      '</div></div>' +
      '<div class="hero-stats">' +
      '<div class="stat"><b>' + qs.length + '</b><span>' + esc(s.name) + '收录题目</span></div>' +
      '<div class="stat"><b>' + ps.length + '</b><span>历年真题 + 模拟卷</span></div>' +
      '<div class="stat"><b>' + DATA.meta.yearMin + '—' + DATA.meta.yearMax + '</b><span>真题年份覆盖</span></div>' +
      '<div class="stat"><b>' + logs.length + '</b><span>已练 · 正确率 ' + rate + '%</span></div>' +
      '</div></section>';

    // 2027 三科真题
    h += '<section class="section"><div class="section-head"><h2>2027 年三科真题<small>今年初试新题，已按原卷题号整理</small></h2></div><div class="feat-grid">';
    SUBJ_IDS.forEach(function (sid) {
      var p = P.get(sid + '-2027');
      if (!p) return;
      var pr = paperProgress(p.id);
      h += '<a class="feat' + (sid === subject ? ' is-current' : '') + '" href="#/paper/' + p.id + '">' +
        '<span class="yr">2027 · ' + esc(SUBJ[sid].name) + '</span>' +
        '<h3>' + esc(p.title.replace('2027 年 · 考研', '')) + ' · ' + p.count + ' 题 / ' + p.total + ' 分</h3>' +
        '<p>' + p.sections.map(function (x) { return x.name + ' ' + x.count; }).join(' · ') + '；含答案与详细解析</p>' +
        '<span class="go">' + (pr.done ? '已完成 ' + pr.done + '/' + pr.total + ' · 继续 →' : '进入做卷 →') + '</span></a>';
    });
    h += '</div></section>';

    // 科目切换
    h += '<section class="section"><div class="section-head"><h2>选择科目</h2></div><div class="subj-grid">';
    SUBJ_IDS.forEach(function (sid) {
      var x = SUBJ[sid];
      h += '<div class="subj-card" data-act="switch-subject" data-id="' + sid + '" role="button" tabindex="0">' +
        '<h3>' + esc(x.name) + (sid === subject ? ' <span class="chip ok">当前</span>' : '') + '</h3>' +
        '<p>' + esc(x.desc) + '</p>' +
        '<div class="nums"><span><b>' + x.questionCount + '</b> 题</span><span><b>' + x.paperCount + '</b> 套卷</span><span><b>' + x.topics.length + '</b> 个考点</span></div></div>';
    });
    h += '</div></section>';

    // 考点
    h += '<section class="section"><div class="section-head"><h2>' + esc(s.name) + '考点<small>点击考点直接开始专项练习</small></h2><a class="more" href="#/practice">自定义练习 →</a></div><div class="topic-cloud">';
    s.topics.forEach(function (t) {
      h += '<span class="topic-chip" data-act="topic-practice" data-topic="' + esc(t.name) + '" role="button" tabindex="0">' + esc(t.name) + ' <b>' + t.count + '</b></span>';
    });
    h += '</div></section>';

    // 模拟卷
    var mocks = ps.filter(function (p) { return p.stage === '模拟' && p.year === 2027; }).slice(0, 4);
    if (mocks.length) {
      h += '<section class="section"><div class="section-head"><h2>27 模拟卷<small>张宇 8 套卷 · 全 22 题 / 150 分</small></h2><a class="more" href="#/papers">全部试卷 →</a></div><div class="paper-grid">';
      mocks.forEach(function (p) { h += paperCard(p); });
      h += '</div></section>';
    }
    return h;
  }

  function paperCard(p) {
    var pr = paperProgress(p.id);
    var pct = pr.total ? Math.round(pr.done / pr.total * 100) : 0;
    return '<a class="paper-card" href="#/paper/' + p.id + '">' +
      '<div class="ptop"><h3>' + esc(p.title) + '</h3><span class="chip ' + (p.stage === '真题' ? '' : 'gray') + '">' + (p.stage === '真题' ? '真题' : '模拟') + '</span></div>' +
      '<div class="pmeta">' + p.count + ' 题 · 满分 ' + p.total + ' 分 · ' + p.sections.map(function (s) { return s.name + ' ' + s.count; }).join(' / ') + '</div>' +
      '<div class="pbar"><i style="width:' + pct + '%"></i></div>' +
      '<div class="pfoot"><span>' + (pr.done ? '已做 ' + pr.done + '/' + pr.total + ' · 正确 ' + pr.ok : '尚未开始') + '</span><b>' + (pr.done ? '继续 →' : '开始 →') + '</b></div></a>';
  }

  /* ============================================================
   * 真题卷列表
   * ============================================================ */
  var paperFilter = 'all';
  function viewPapers() {
    var ps = papersBySubj[subject];
    var real = ps.filter(function (p) { return p.stage === '真题'; });
    var mock = ps.filter(function (p) { return p.stage === '模拟'; });
    var h = '<div class="page-head"><div><h1>' + esc(subjName(subject)) + ' · 真题卷</h1><p>共 ' + ps.length + ' 套卷：历年真题 ' + real.length + ' 套（2010—2027）+ 模拟卷 ' + mock.length + ' 套</p></div></div>';
    h += '<div class="filter-row">' +
      ['all:全部', 'real:真题', 'mock:模拟'].map(function (x) {
        var k = x.split(':')[0], n = x.split(':')[1];
        return '<button type="button" class="tab-btn' + (paperFilter === k ? ' is-on' : '') + '" data-act="paper-filter" data-k="' + k + '">' + n + '</button>';
      }).join('') + '</div>';

    if (paperFilter !== 'mock') {
      h += '<section class="section" style="margin-top:6px"><div class="section-head"><h2>历年真题<small>' + real.length + ' 套 · 2010—2027</small></h2></div><div class="paper-grid">';
      real.forEach(function (p) { h += paperCard(p); });
      h += '</div></section>';
    }
    if (paperFilter !== 'real') {
      h += '<section class="section"><div class="section-head"><h2>模拟卷<small>' + mock.length + ' 套 · 李林 4 套卷 / 张宇 8 套卷</small></h2></div><div class="paper-grid">';
      mock.forEach(function (p) { h += paperCard(p); });
      h += '</div></section>';
    }
    return h;
  }

  /* ============================================================
   * 试卷详情
   * ============================================================ */
  function viewPaper(pid) {
    var p = P.get(pid);
    if (!p) return '<div class="empty"><b>没有找到这套试卷</b><a href="#/papers">返回真题卷</a></div>';
    var pr = paperProgress(p.id);
    var h = '<div class="crumbs"><a href="#/home">首页</a><span>/</span><a href="#/papers">真题卷</a><span>/</span><span>' + esc(p.title) + '</span></div>';
    h += '<div class="paper-hero"><div><h1>' + esc(p.title) + '</h1><div class="ph-meta"><span>' + esc(subjName(p.subjectId)) + '</span><span>' + p.year + ' 年</span><span>' + (p.stage === '真题' ? '历年真题' : '模拟卷') + '</span><span>' + p.count + ' 题</span><span>满分 ' + p.total + '</span></div></div>' +
      '<div class="btn-row">' +
      '<button type="button" class="btn" data-act="start-paper" data-id="' + p.id + '">' + (pr.done ? '重新开始做卷' : '开始做卷') + '</button>' +
      (pr.done ? '<button type="button" class="btn" data-act="clear-paper" data-id="' + p.id + '">清空本卷进度</button>' : '') +
      '</div></div>';

    h += '<div class="section"><div class="section-head"><h2>题目列表<small>' + (pr.done ? '已完成 ' + pr.done + '/' + pr.total + '，答对 ' + pr.ok : '按题号顺序排列，点击任意题目可查看答案与解析') + '</small></h2></div>';
    var lastSec = '';
    p.items.forEach(function (it) {
      var q = Q.get(it.qid);
      if (!q) return;
      if (it.section !== lastSec) {
        lastSec = it.section;
        var sec = p.sections.filter(function (s) { return s.name === it.section; })[0];
        h += '<div class="section-head" style="margin:16px 0 8px"><h2 style="font-size:15px;color:var(--brand-2)">' + esc(it.section) + '<small>' + (sec ? sec.count + ' 题 · ' + sec.total + ' 分' : '') + '</small></h2></div><div class="qlist">';
      }
      var d = S.done[p.id] || {};
      var st = d[it.qid] === 1 ? ' done-ok' : (d[it.qid] === 0 ? ' done-bad' : '');
      h += '<a class="qrow' + st + '" href="#/q/' + q.id + '">' +
        '<span class="num">' + it.number + '</span>' +
        '<span class="qtext">' + esc(snippet(q.question, 96)) + '</span>' +
        '<span class="qright"><span class="chip gray">' + esc(q.topic) + '</span><span class="chip">' + TYPE_NAME[q.type] + ' · ' + it.score + ' 分</span></span></a>';
    });
    h += '</div></div>';
    return h;
  }

  /* ============================================================
   * 题库
   * ============================================================ */
  var bank = { kw: '', type: '', topic: '', year: '', stage: '', page: 1, size: 10 };

  function bankFiltered() {
    var kw = bank.kw.trim().toLowerCase();
    return bySubj[subject].filter(function (q) {
      if (bank.type && q.type !== bank.type) return false;
      if (bank.topic && q.topic !== bank.topic) return false;
      if (bank.year && String(q.year) !== bank.year) return false;
      if (bank.stage && q.stage !== bank.stage) return false;
      if (kw) {
        var hay = (q.question + ' ' + q.topic + ' ' + q.id + ' ' + q.answer).toLowerCase();
        if (hay.indexOf(kw) < 0) return false;
      }
      return true;
    }).sort(function (a, b) { return b.year - a.year || (a.id < b.id ? -1 : 1); });
  }

  function viewBank() {
    var s = SUBJ[subject];
    var years = [];
    bySubj[subject].forEach(function (q) { if (years.indexOf(q.year) < 0) years.push(q.year); });
    years.sort(function (a, b) { return b - a; });
    var h = '<div class="page-head"><div><h1>' + esc(s.name) + ' · 题库</h1><p>共 ' + bySubj[subject].length + ' 道题，可按关键词、题型、考点、年份与真题/模拟筛选</p></div></div>';
    h += '<div class="bank-toolbar">' +
      '<div class="search-wrap"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.6-3.6"/></svg>' +
      '<input id="bank-kw" type="search" placeholder="搜索题干 / 考点，例如：极限、二次型、中值定理" value="' + esc(bank.kw) + '"></div>' +
      '<select class="ky-select" id="bank-type"><option value="">全部题型</option>' +
      ['choice', 'blank', 'calculation'].map(function (t) { return '<option value="' + t + '"' + (bank.type === t ? ' selected' : '') + '>' + TYPE_FULL[t] + '</option>'; }).join('') + '</select>' +
      '<select class="ky-select" id="bank-topic"><option value="">全部考点</option>' +
      s.topics.map(function (t) { return '<option value="' + esc(t.name) + '"' + (bank.topic === t.name ? ' selected' : '') + '>' + esc(t.name) + '（' + t.count + '）</option>'; }).join('') + '</select>' +
      '<select class="ky-select" id="bank-year"><option value="">全部年份</option>' +
      years.map(function (y) { return '<option value="' + y + '"' + (bank.year === String(y) ? ' selected' : '') + '>' + y + ' 年</option>'; }).join('') + '</select>' +
      '<select class="ky-select" id="bank-stage"><option value="">真题 + 模拟</option>' +
      '<option value="真题"' + (bank.stage === '真题' ? ' selected' : '') + '>仅真题</option>' +
      '<option value="模拟"' + (bank.stage === '模拟' ? ' selected' : '') + '>仅模拟题</option></select>' +
      '</div><div id="bank-area"></div>';
    setTimeout(renderBankList, 0);
    return h;
  }

  function renderBankList() {
    var area = document.getElementById('bank-area');
    if (!area) return;
    var list = bankFiltered();
    var total = list.length;
    var pages = Math.max(1, Math.ceil(total / bank.size));
    if (bank.page > pages) bank.page = pages;
    if (bank.page < 1) bank.page = 1;
    var start = (bank.page - 1) * bank.size;
    var rows = list.slice(start, start + bank.size);
    var h = '<div class="bank-count">共找到 <b>' + total + '</b> 道题' + (bank.page > 1 ? ' · 第 ' + bank.page + ' / ' + pages + ' 页' : '') +
      (bank.kw || bank.type || bank.topic || bank.year || bank.stage ? ' · <a href="javascript:void(0)" data-act="bank-reset">清除筛选</a>' : '') + '</div>';
    if (!rows.length) {
      h += '<div class="empty"><b>没有符合条件的题目</b>换个关键词，或清除部分筛选条件试试</div>';
    } else {
      h += '<div class="bank-list">';
      rows.forEach(function (q, i) {
        h += '<div class="bq"><div class="bq-top">' + chips(q) + '<span class="spacer"></span>' +
          '<button type="button" class="btn btn-sm" data-act="open-q" data-id="' + q.id + '">看答案与解析</button></div>' +
          '<div class="bq-q">' + rich(q.question) + '</div>' +
          '<div class="bq-foot"><span class="muted" style="font-size:12px">' + esc(srcLabel(q)) + ' · ' + q.score + ' 分</span>' +
          '<span class="btn-row"><button type="button" class="btn btn-sm btn-primary" data-act="start-single" data-id="' + q.id + '">做这题</button></span></div></div>';
      });
      h += '</div>';
    }
    if (pages > 1) {
      h += '<div class="pager">';
      h += '<button type="button" data-act="bank-page" data-p="' + (bank.page - 1) + '"' + (bank.page <= 1 ? ' disabled' : '') + '>上一页</button>';
      var from = Math.max(1, Math.min(bank.page - 2, pages - 4)), to = Math.min(pages, Math.max(bank.page + 2, 5));
      if (from > 1) h += '<button type="button" data-act="bank-page" data-p="1">1</button>' + (from > 2 ? '<span class="muted" style="align-self:center">…</span>' : '');
      for (var p = from; p <= to; p++) h += '<button type="button" class="' + (p === bank.page ? 'is-on' : '') + '" data-act="bank-page" data-p="' + p + '">' + p + '</button>';
      if (to < pages) h += (to < pages - 1 ? '<span class="muted" style="align-self:center">…</span>' : '') + '<button type="button" data-act="bank-page" data-p="' + pages + '">' + pages + '</button>';
      h += '<button type="button" data-act="bank-page" data-p="' + (bank.page + 1) + '"' + (bank.page >= pages ? ' disabled' : '') + '>下一页</button></div>';
    }
    area.innerHTML = h;
  }

  function bindBankEvents() {
    var kw = document.getElementById('bank-kw');
    var ty = document.getElementById('bank-type');
    var tp = document.getElementById('bank-topic');
    var yr = document.getElementById('bank-year');
    var st = document.getElementById('bank-stage');
    if (kw) kw.addEventListener('input', function () { bank.kw = kw.value; bank.page = 1; renderBankList(); });
    if (ty) ty.addEventListener('change', function () { bank.type = ty.value; bank.page = 1; renderBankList(); });
    if (tp) tp.addEventListener('change', function () { bank.topic = tp.value; bank.page = 1; renderBankList(); });
    if (yr) yr.addEventListener('change', function () { bank.year = yr.value; bank.page = 1; renderBankList(); });
    if (st) st.addEventListener('change', function () { bank.stage = st.value; bank.page = 1; renderBankList(); });
  }

  /* ============================================================
   * 单题详情
   * ============================================================ */
  function viewQuestion(qid) {
    var q = Q.get(qid);
    if (!q) return '<div class="empty"><b>题目不存在</b><a href="#/bank">返回题库</a></div>';
    var p = P.get(q.paperId);
    var w = S.wrong[q.id];
    var h = '<div class="crumbs"><a href="#/home">首页</a><span>/</span><a href="#/bank">题库</a><span>/</span><span>' + esc(srcLabel(q)) + '</span></div>';
    h += '<div class="q-card">';
    h += '<div class="q-meta"><span class="chip">' + esc(subjName(q.subjectId)) + '</span>' + chips(q) +
      '<span class="chip gray">' + q.score + ' 分</span>' +
      (p ? '<span class="chip gray">' + esc(p.title) + ' · 第 ' + qRankInPaper(q.id) + ' 题</span>' : '') +
      (w ? '<span class="chip bad">错题本 · 错 ' + w.n + ' 次</span>' : '') + '</div>';
    h += qBody(q, { revealed: true, pick: -1 });
    h += answerBlock(q);
    h += explBlock(q);
    h += '<div class="quiz-bar"><div class="btn-row">' +
      '<button type="button" class="btn btn-sm" data-act="toggle-wrong" data-id="' + q.id + '">' + (w ? '移出错题本' : '加入错题本') + '</button>' +
      '<button type="button" class="btn btn-sm" data-act="start-single" data-id="' + q.id + '">做这题</button>' +
      '</div><div class="quiz-nav">' +
      '<button type="button" class="btn btn-sm" data-act="q-prev" data-id="' + q.id + '">上一题</button>' +
      '<button type="button" class="btn btn-sm" data-act="q-next" data-id="' + q.id + '">下一题</button>' +
      '</div></div>';
    h += '</div>';
    return h;
  }

  function moveSibling(qid, dir) {
    var q = Q.get(qid);
    if (!q) return;
    var list = bySubj[q.subjectId];
    var idx = list.findIndex(function (x) { return x.id === qid; });
    var next = list[idx + dir];
    if (!next) { toast(dir < 0 ? '已经是第一题' : '已经是最后一题'); return; }
    location.hash = '#/q/' + next.id;
  }

  /* ============================================================
   * 专项练习设置
   * ============================================================ */
  var practice = { topic: '', type: '', count: 10 };

  function viewPractice(query) {
    if (query && query.topic) practice.topic = query.topic;
    var s = SUBJ[subject];
    if (practice.topic && !s.topics.some(function (t) { return t.name === practice.topic; })) practice.topic = '';
    var pool = bySubj[subject].filter(function (q) {
      return (!practice.topic || q.topic === practice.topic) && (!practice.type || q.type === practice.type);
    });
    var h = '<div class="page-head"><div><h1>专项练习</h1><p>按考点、题型抽题，提交后即时判分并保存错题</p></div></div>';
    h += '<div class="panel"><h3>练习设置 · ' + esc(s.name) + '</h3><p class="hint">当前条件下共有 ' + pool.length + ' 道题可选</p>';
    h += '<div class="field"><label>考点</label><div class="topic-cloud">' +
      '<button type="button" class="pill' + (!practice.topic ? ' is-on' : '') + '" data-act="practice-topic" data-topic="">全部考点</button>' +
      s.topics.map(function (t) {
        return '<button type="button" class="pill' + (practice.topic === t.name ? ' is-on' : '') + '" data-act="practice-topic" data-topic="' + esc(t.name) + '">' + esc(t.name) + '（' + t.count + '）</button>';
      }).join('') + '</div></div>';
    h += '<div class="field"><label>题型</label><div class="opt-row">' +
      [['', '全部'], ['choice', '选择题'], ['blank', '填空题'], ['calculation', '解答题']].map(function (x) {
        return '<button type="button" class="pill' + (practice.type === x[0] ? ' is-on' : '') + '" data-act="practice-type" data-v="' + x[0] + '">' + x[1] + '</button>';
      }).join('') + '</div></div>';
    h += '<div class="field"><label>题量</label><div class="opt-row">' +
      [5, 10, 15, 20].map(function (n) {
        return '<button type="button" class="pill' + (practice.count === n ? ' is-on' : '') + '" data-act="practice-count" data-n="' + n + '">' + n + ' 题</button>';
      }).join('') + '</div></div>';
    h += '<div class="btn-row"><button type="button" class="btn btn-primary" data-act="practice-start"' + (pool.length ? '' : ' disabled') + '>开始专项练习</button>' +
      '<button type="button" class="btn" data-act="practice-wrong">只练错题（' + wrongIds(subject).length + '）</button></div></div>';

    // 说明
    h += '<div class="section"><div class="section-head"><h2>使用提示</h2></div><div class="panel"><div class="expl-body" style="font-size:14px">' +
      '<p style="margin:0 0 6px">· 选择题点选选项后立即判分；填空题、解答题先「查看答案」再自评「答对 / 答错」。</p>' +
      '<p style="margin:0 0 6px">· 答错的题自动进入错题本，按科目分别统计；错题在「错题本」中可整组重练。</p>' +
      '<p style="margin:0">· 所有练习记录保存在本机浏览器，可在「学习记录」里导出备份。</p></div></div></div>';
    return h;
  }

  /* ============================================================
   * 做题（quiz）
   * ============================================================ */
  function startQuiz(list, mode, title, paperId) {
    if (!list.length) { toast('没有可用的题目'); return; }
    quiz = {
      list: list.slice(), idx: 0, mode: mode, title: title || '', paperId: paperId || '',
      answers: {}, startedAt: Date.now(), finished: false
    };
    saveQuiz();
    if ((location.hash || '') === '#/quiz') render(true); else location.hash = '#/quiz';
  }

  function quizQ() {
    if (!quiz) return null;
    return Q.get(quiz.list[quiz.idx]);
  }

  function submitAnswer(q, ok, extra) {
    var a = quiz.answers[q.id] || {};
    a.ok = ok;
    if (extra) Object.assign(a, extra);
    quiz.answers[q.id] = a;
    saveQuiz();
    var already = a._rec;
    if (!already) { a._rec = 1; record(q, ok, quiz.mode); }
    else if (a._rec) { /* 同题重做不改记录 */ }
    saveQuiz();
  }

  function viewQuiz() {
    if (!quiz || !quiz.list || !quiz.list.length) {
      return '<div class="empty"><b>当前没有进行中的练习</b><a href="#/practice">去专项练习挑一组题</a> 或 <a href="#/papers">打开一套真题卷</a></div>';
    }
    if (quiz.finished) return viewQuizSummary();
    var q = quizQ();
    if (!q) return viewQuizSummary();
    var a = quiz.answers[q.id] || {};
    var answered = Object.keys(quiz.answers).filter(function (k) { return quiz.answers[k].ok !== undefined; });
    var okN = answered.filter(function (k) { return quiz.answers[k].ok === true; }).length;

    var h = '<div class="quiz-head">' +
      '<span class="qh-title">' + esc(quiz.title || '练习') + '</span>' +
      '<span class="chip">第 ' + (quiz.idx + 1) + ' / ' + quiz.list.length + ' 题</span>' +
      '<span class="chip ok">答对 ' + okN + '</span>' +
      '<div class="quiz-progress"><i style="width:' + Math.round(answered.length / quiz.list.length * 100) + '%"></i></div>' +
      '<button type="button" class="btn btn-sm" data-act="quiz-exit">退出</button></div>';

    h += '<div class="q-card">';
    h += '<div class="q-meta">' + chips(q) + '<span class="chip gray">' + q.score + ' 分</span><span class="chip gray">' + esc(srcLabel(q)) + '</span></div>';

    if (q.type === 'choice') {
      var revealed = !!a.ok || a.pick !== undefined;
      h += qBody(q, { revealed: revealed, pick: a.pick === undefined ? -1 : a.pick, clickable: !revealed });
      if (revealed) {
        var picked = a.pick;
        var right = LETTERS[picked] === q.answer;
        h += '<div class="self-judge"><span class="chip ' + (right ? 'ok' : 'bad') + '">' + (right ? '回答正确' : '回答错误，正确答案是 ' + q.answer) + '</span></div>';
        h += answerBlock(q, false);
        h += explBlock(q);
      }
    } else {
      h += qBody(q, { revealed: false });
      if (a.revealed) {
        h += answerBlock(q);
        h += explBlock(q);
        var judged = a.ok !== undefined;
        if (!judged) {
          h += '<div class="self-judge"><span class="muted" style="align-self:center;font-size:13px">对照解析自评：</span>' +
            '<button type="button" class="btn btn-sm btn-primary" data-act="judge" data-ok="1">我答对了</button>' +
            '<button type="button" class="btn btn-sm btn-danger" data-act="judge" data-ok="0">我答错了</button></div>';
        } else {
          h += '<div class="self-judge"><span class="chip ' + (a.ok ? 'ok' : 'bad') + '">' + (a.ok ? '已记为答对' : '已记为答错，已收入错题本') + '</span></div>';
        }
      } else {
        h += '<div class="self-judge" style="margin-top:16px"><button type="button" class="btn btn-primary" data-act="reveal">查看答案</button>' +
          '<span class="muted" style="align-self:center;font-size:12.5px">先动笔算一算，再看答案</span></div>';
      }
    }

    h += '<div class="quiz-bar"><div class="quiz-nav">' +
      '<button type="button" class="btn" data-act="quiz-prev"' + (quiz.idx === 0 ? ' disabled' : '') + '>上一题</button>' +
      '</div><div class="quiz-nav">';
    if (quiz.idx < quiz.list.length - 1) {
      h += '<button type="button" class="btn btn-primary" data-act="quiz-next">下一题</button>';
    }
    h += '<button type="button" class="btn' + (quiz.idx === quiz.list.length - 1 ? ' btn-primary' : '') + '" data-act="quiz-finish">完成练习</button>';
    h += '</div></div>';

    h += '<div class="dots">';
    quiz.list.forEach(function (qid, i) {
      var ans = quiz.answers[qid];
      var cls = '';
      if (i === quiz.idx) cls = 'is-cur';
      if (ans && ans.ok === true) cls += ' is-ok';
      if (ans && ans.ok === false) cls += ' is-bad';
      h += '<button type="button" class="' + cls + '" data-act="quiz-goto" data-i="' + i + '">' + (i + 1) + '</button>';
    });
    h += '</div></div>';
    return h;
  }

  function viewQuizSummary() {
    var list = quiz.list;
    var answered = list.filter(function (id) { var a = quiz.answers[id]; return a && a.ok !== undefined; });
    var okN = answered.filter(function (id) { return quiz.answers[id].ok === true; });
    var wrongList = answered.filter(function (id) { return quiz.answers[id].ok === false; });
    var skipped = list.length - answered.length;
    var h = '<div class="q-card" style="text-align:center">' +
      '<div class="chip" style="margin-bottom:8px">' + esc(quiz.title || '练习完成') + '</div>' +
      '<h1 style="margin:6px 0 4px;font-size:26px">' + (answered.length ? Math.round(okN.length / answered.length * 100) + '%' : '—') + '</h1>' +
      '<p class="muted" style="margin:0 0 14px">共 ' + list.length + ' 题，已作答 ' + answered.length + ' 题，答对 ' + okN.length + ' 题' + (skipped ? '，跳过 ' + skipped + ' 题' : '') + '</p>' +
      '<div class="btn-row" style="justify-content:center">' +
      (wrongList.length ? '<button type="button" class="btn btn-primary" data-act="redo-wrong">重练错题（' + wrongList.length + '）</button>' : '') +
      '<a class="btn" href="#/home">返回首页</a><a class="btn" href="#/papers">看看真题卷</a></div>';

    if (wrongList.length) {
      h += '<div class="section" style="text-align:left"><div class="section-head"><h2 style="font-size:15px">本次错题</h2></div><div class="qlist">';
      wrongList.forEach(function (qid) {
        var q = Q.get(qid);
        h += '<a class="qrow done-bad" href="#/q/' + qid + '"><span class="num">' + q.year + '</span><span class="qtext">' + esc(snippet(q.question, 90)) + '</span><span class="qright"><span class="chip bad">' + esc(q.topic) + '</span></span></a>';
      });
      h += '</div></div>';
    }
    h += '</div>';
    return h;
  }

  function finishQuiz() {
    if (!quiz) return;
    var answered = quiz.list.filter(function (id) { var a = quiz.answers[id]; return a && a.ok !== undefined; });
    if (!answered.length) {
      if (!confirm('还没有作答任何题目，确定要结束本次练习吗？')) return;
    }
    var okN = answered.filter(function (id) { return quiz.answers[id].ok === true; }).length;
    quiz.finished = true;
    S.sessions.push({ ts: Date.now(), mode: quiz.mode, title: quiz.title || '', total: quiz.list.length, answered: answered.length, ok: okN });
    save();
    saveQuiz();
    render(true);
  }

  function bindQuizKeys() {
    // 仅当焦点不在输入框时，允许键盘 1-4 选项
    if (window.__kyKeys) return;
    window.__kyKeys = true;
    document.addEventListener('keydown', function (e) {
      if (!quiz || quiz.finished || (location.hash || '').indexOf('#/quiz') !== 0) return;
      var tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      var q = quizQ();
      if (!q || q.type !== 'choice') return;
      var a = quiz.answers[q.id] || {};
      if (a.pick !== undefined) return;
      var i = '1234'.indexOf(e.key);
      if (i >= 0) { pickOption(i); }
    });
  }

  /* ============================================================
   * 错题本
   * ============================================================ */
  function viewMistakes() {
    var ids = wrongIds(subject);
    var h = '<div class="page-head"><div><h1>' + esc(subjName(subject)) + ' · 错题本</h1><p>答错的题目自动收录，按最近出错时间排序；在错题重练中答对会自动移出</p></div>' +
      (ids.length ? '<div class="btn-row"><button type="button" class="btn btn-primary" data-act="redo-all-wrong">全部重练（' + ids.length + '）</button><button type="button" class="btn btn-danger" data-act="clear-wrong">清空错题本</button></div>' : '') + '</div>';
    if (!ids.length) {
      return h + '<div class="empty"><b>错题本还是空的</b>去 <a href="#/papers">真题卷</a> 或 <a href="#/practice">专项练习</a> 做几题吧</div>';
    }
    h += '<div class="bank-list">';
    ids.forEach(function (id) {
      var q = Q.get(id);
      var w = S.wrong[id];
      h += '<div class="bq"><div class="bq-top">' + chips(q) + '<span class="chip bad">错 ' + w.n + ' 次</span><span class="spacer"></span>' +
        '<span class="muted" style="font-size:12px">' + fmtTime(w.ts) + '</span></div>' +
        '<div class="bq-q">' + rich(q.question) + '</div>' +
        '<div class="bq-foot"><span class="muted" style="font-size:12px">' + esc(srcLabel(q)) + '</span>' +
        '<span class="btn-row"><button type="button" class="btn btn-sm" data-act="open-q" data-id="' + q.id + '">看解析</button>' +
        '<button type="button" class="btn btn-sm btn-primary" data-act="redo-one" data-id="' + q.id + '">重做</button>' +
        '<button type="button" class="btn btn-sm btn-danger" data-act="remove-wrong" data-id="' + q.id + '">移除</button></span></div></div>';
    });
    h += '</div>';
    return h;
  }

  /* ============================================================
   * 学习记录
   * ============================================================ */
  function acc(logs) {
    if (!logs.length) return 0;
    return Math.round(logs.filter(function (l) { return l.ok === true; }).length / logs.length * 100);
  }

  function viewRecords() {
    var logs = subjLog(subject);
    var all = S.log;
    var today = todayLogCount();
    var wrongN = wrongIds(subject).length;
    var h = '<div class="page-head"><div><h1>学习记录</h1><p>日志只保存在当前浏览器；可导出备份文件，换设备时导入恢复</p></div>' +
      '<div class="btn-row"><button type="button" class="btn btn-sm" data-act="export-data">导出记录</button>' +
      '<button type="button" class="btn btn-sm" data-act="import-data">导入记录</button>' +
      '<button type="button" class="btn btn-sm btn-danger" data-act="reset-data">清空全部记录</button>' +
      '<input type="file" id="import-file" accept="application/json,.json" hidden></div></div>';

    h += '<div class="stat-grid">' +
      '<div class="kpi"><b>' + all.length + '</b><span>累计作答（题次）</span></div>' +
      '<div class="kpi"><b>' + acc(all) + '%</b><span>总正确率</span></div>' +
      '<div class="kpi"><b>' + today + '</b><span>今日已练</span></div>' +
      '<div class="kpi"><b>' + wrongN + '</b><span>' + esc(subjName(subject)) + ' 待复习错题</span></div></div>';

    // 分科目
    h += '<div class="section"><div class="section-head"><h2>各科概况</h2></div><div class="panel"><table class="tbl"><thead><tr><th>科目</th><th>作答</th><th>正确</th><th>正确率</th><th>错题</th></tr></thead><tbody>';
    SUBJ_IDS.forEach(function (sid) {
      var ls = subjLog(sid);
      var okN = ls.filter(function (l) { return l.ok === true; }).length;
      h += '<tr><td><b>' + esc(subjName(sid)) + '</b>' + (sid === subject ? ' <span class="chip ok">当前</span>' : '') + '</td><td>' + ls.length + '</td><td>' + okN + '</td><td>' + acc(ls) + '%</td><td>' + wrongIds(sid).length + '</td></tr>';
    });
    h += '</tbody></table></div></div>';

    // 当前科目 题型 / 考点
    h += '<div class="section"><div class="section-head"><h2>' + esc(subjName(subject)) + ' · 正确率分布</h2></div><div class="panel">';
    if (!logs.length) {
      h += '<p class="muted" style="margin:0">还没有练习记录，先做一组题吧。</p>';
    } else {
      h += '<div style="font-size:13px;font-weight:700;color:var(--ink-2);margin-bottom:8px">按题型</div>';
      ['choice', 'blank', 'calculation'].forEach(function (t) {
        var ls = logs.filter(function (l) { var q = Q.get(l.qid); return q && q.type === t; });
        if (!ls.length) return;
        h += '<div class="bar-row"><span>' + TYPE_FULL[t] + '（' + ls.length + '）</span><div class="bar"><i style="width:' + acc(ls) + '%"></i></div><span>' + acc(ls) + '%</span></div>';
      });
      h += '<div style="font-size:13px;font-weight:700;color:var(--ink-2);margin:14px 0 8px">按考点（练习量前 8）</div>';
      var map = {};
      logs.forEach(function (l) {
        var q = Q.get(l.qid);
        if (!q) return;
        var m = map[q.topic] || { n: 0, ok: 0 };
        m.n++; if (l.ok === true) m.ok++;
        map[q.topic] = m;
      });
      Object.keys(map).sort(function (a, b) { return map[b].n - map[a].n; }).slice(0, 8).forEach(function (tp) {
        var m = map[tp];
        var pct = Math.round(m.ok / m.n * 100);
        h += '<div class="bar-row"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(tp) + '（' + m.n + '）</span><div class="bar"><i style="width:' + pct + '%"></i></div><span>' + pct + '%</span></div>';
      });
    }
    h += '</div></div>';

    // 最近练习
    h += '<div class="section"><div class="section-head"><h2>最近作答<small>最多显示 25 条</small></h2></div><div class="panel" style="overflow-x:auto"><table class="tbl"><thead><tr><th>时间</th><th>科目</th><th>考点</th><th>题目</th><th>结果</th><th>模式</th></tr></thead><tbody>';
    var recent = all.slice(-25).reverse();
    if (!recent.length) h += '<tr><td colspan="6" class="muted">暂无记录</td></tr>';
    var MODE_NAME = { practice: '专项练习', paper: '整卷练习', mistake: '错题重练', single: '单题练习', random: '随机练习' };
    recent.forEach(function (l) {
      var q = Q.get(l.qid);
      if (!q) return;
      h += '<tr><td>' + fmtTime(l.ts) + '</td><td>' + esc(subjName(q.subjectId)) + '</td><td>' + esc(q.topic) + '</td>' +
        '<td><a href="#/q/' + q.id + '">' + esc(snippet(q.question, 34)) + '</a></td>' +
        '<td>' + (l.ok === true ? '<span class="chip ok">对</span>' : (l.ok === false ? '<span class="chip bad">错</span>' : '—')) + '</td>' +
        '<td>' + (MODE_NAME[l.mode] || '练习') + '</td></tr>';
    });
    h += '</tbody></table></div></div>';

    // 练习场次
    if (S.sessions.length) {
      h += '<div class="section"><div class="section-head"><h2>练习场次<small>最近 ' + Math.min(10, S.sessions.length) + ' 次</small></h2></div><div class="panel"><table class="tbl"><thead><tr><th>时间</th><th>内容</th><th>作答</th><th>答对</th></tr></thead><tbody>';
      S.sessions.slice(-10).reverse().forEach(function (s) {
        h += '<tr><td>' + fmtTime(s.ts) + '</td><td>' + esc(s.title || '练习') + '</td><td>' + (s.answered || 0) + ' / ' + s.total + '</td><td>' + s.ok + '</td></tr>';
      });
      h += '</tbody></table></div></div>';
    }
    return h;
  }

  function bindRecordsEvents() {
    var f = document.getElementById('import-file');
    if (!f) return;
    f.addEventListener('change', function () {
      var file = f.files && f.files[0];
      if (!file) return;
      var fr = new FileReader();
      fr.onload = function () {
        try {
          var o = JSON.parse(String(fr.result));
          if (!o || typeof o !== 'object') throw new Error('bad');
          S.wrong = o.wrong || {}; S.done = o.done || {}; S.log = o.log || []; S.sessions = o.sessions || [];
          save();
          toast('已导入学习记录');
          render();
        } catch (e) { toast('文件格式不正确，导入失败'); }
      };
      fr.readAsText(file);
      f.value = '';
    });
  }

  /* ============================================================
   * 交互动作
   * ============================================================ */
  function switchSubject(sid) {
    if (SUBJ_IDS.indexOf(sid) < 0) return;
    subject = sid;
    try { localStorage.setItem(SUBJ_KEY, sid); } catch (e) { /* ignore */ }
    bank.page = 1; bank.topic = ''; bank.year = '';
    practice.topic = '';
    render();
  }

  function pickOption(i) {
    if (!quiz) return;
    var q = quizQ();
    if (!q || q.type !== 'choice') return;
    var a = quiz.answers[q.id] || {};
    if (a.pick !== undefined) return;
    a.pick = i;
    quiz.answers[q.id] = a;
    submitAnswer(q, LETTERS[i] === q.answer, { pick: i });
    render();
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('[data-act]') : null;
    if (!t) return;
    var act = t.getAttribute('data-act');
    if (act === 'switch-subject') { switchSubject(t.getAttribute('data-id')); return; }
    if (act === 'topic-practice') {
      practice.topic = t.getAttribute('data-topic') || '';
      location.hash = '#/practice?topic=' + encodeURIComponent(practice.topic);
      return;
    }
    if (act === 'today-random') {
      var list = shuffle(bySubj[subject]).slice(0, 5).map(function (q) { return q.id; });
      startQuiz(list, 'random', subjName(subject) + ' · 随机 5 题');
      return;
    }
    if (act === 'start-paper') {
      var p = P.get(t.getAttribute('data-id'));
      if (!p) return;
      var pr = paperProgress(p.id);
      if (pr.done && !confirm('本卷已有做题记录，重新开始会覆盖进度，是否继续？')) return;
      if (pr.done) { S.done[p.id] = {}; save(); }
      startQuiz(p.items.map(function (it) { return it.qid; }), 'paper', p.title, p.id);
      return;
    }
    if (act === 'clear-paper') {
      var pid = t.getAttribute('data-id');
      if (confirm('确定清空这套试卷的做题进度吗？')) { S.done[pid] = {}; save(); toast('已清空本卷进度'); render(); }
      return;
    }
    if (act === 'paper-filter') { paperFilter = t.getAttribute('data-k'); render(); return; }
    if (act === 'open-q') { location.hash = '#/q/' + t.getAttribute('data-id'); return; }
    if (act === 'start-single') {
      var q = Q.get(t.getAttribute('data-id'));
      if (q) startQuiz([q.id], 'single', '单题练习 · ' + q.topic + ' · ' + q.year);
      return;
    }
    if (act === 'resume-quiz') { location.hash = '#/quiz'; return; }
    if (act === 'q-prev') { moveSibling(t.getAttribute('data-id'), -1); return; }
    if (act === 'q-next') { moveSibling(t.getAttribute('data-id'), 1); return; }
    if (act === 'toggle-wrong') {
      var id = t.getAttribute('data-id');
      if (S.wrong[id]) { delete S.wrong[id]; toast('已移出错题本'); } else { S.wrong[id] = { n: 1, ts: Date.now() }; toast('已加入错题本'); }
      save(); render();
      return;
    }
    if (act === 'practice-topic') { practice.topic = t.getAttribute('data-topic') || ''; render(); return; }
    if (act === 'practice-type') { practice.type = t.getAttribute('data-v') || ''; render(); return; }
    if (act === 'practice-count') { practice.count = Number(t.getAttribute('data-n')) || 10; render(); return; }
    if (act === 'practice-start') {
      var pool = bySubj[subject].filter(function (q) {
        return (!practice.topic || q.topic === practice.topic) && (!practice.type || q.type === practice.type);
      });
      if (!pool.length) { toast('当前条件下没有题目'); return; }
      var picked = shuffle(pool).slice(0, Math.min(practice.count, pool.length)).map(function (q) { return q.id; });
      startQuiz(picked, 'practice', subjName(subject) + ' · 专项练习 · ' + (practice.topic || '全部考点') + ' · ' + picked.length + ' 题');
      return;
    }
    if (act === 'practice-wrong') {
      var ids = wrongIds(subject);
      if (!ids.length) { toast('错题本还是空的'); return; }
      startQuiz(shuffle(ids), 'mistake', subjName(subject) + ' · 错题重练（' + ids.length + ' 题）');
      return;
    }
    if (act === 'pick-opt') { pickOption(Number(t.getAttribute('data-i'))); return; }
    if (act === 'reveal') {
      var qc = quizQ();
      if (!qc) return;
      var a = quiz.answers[qc.id] || {};
      a.revealed = true;
      quiz.answers[qc.id] = a;
      saveQuiz(); render();
      return;
    }
    if (act === 'judge') {
      var qj = quizQ();
      if (!qj) return;
      submitAnswer(qj, t.getAttribute('data-ok') === '1');
      render();
      return;
    }
    if (act === 'quiz-prev') { if (quiz && quiz.idx > 0) { quiz.idx--; saveQuiz(); render(true); } return; }
    if (act === 'quiz-next') { if (quiz && quiz.idx < quiz.list.length - 1) { quiz.idx++; saveQuiz(); render(true); } return; }
    if (act === 'quiz-goto') { if (quiz) { quiz.idx = Number(t.getAttribute('data-i')) || 0; saveQuiz(); render(true); } return; }
    if (act === 'quiz-finish') { finishQuiz(); return; }
    if (act === 'quiz-exit') {
      if (confirm('退出后本次练习进度会保留，可在首页“继续上次练习”回到这里。确定退出？')) { location.hash = '#/home'; }
      return;
    }
    if (act === 'redo-wrong') {
      var wl = quiz.list.filter(function (id) { var a = quiz.answers[id]; return a && a.ok === false; });
      if (wl.length) startQuiz(wl, 'mistake', '错题重练 · ' + wl.length + ' 题'); else toast('本次没有错题');
      return;
    }
    if (act === 'redo-one') {
      var qid = t.getAttribute('data-id');
      startQuiz([qid], 'mistake', '错题重练 · ' + (Q.get(qid) ? Q.get(qid).topic : ''));
      return;
    }
    if (act === 'redo-all-wrong') {
      var wids = wrongIds(subject);
      if (!wids.length) { toast('错题本还是空的'); return; }
      startQuiz(shuffle(wids), 'mistake', subjName(subject) + ' · 错题重练（' + wids.length + ' 题）');
      return;
    }
    if (act === 'remove-wrong') { delete S.wrong[t.getAttribute('data-id')]; save(); render(); toast('已移出错题本'); return; }
    if (act === 'clear-wrong') {
      if (!confirm('确定清空当前科目的错题本吗？')) return;
      wrongIds(subject).forEach(function (id) { delete S.wrong[id]; });
      save(); render(); toast('错题本已清空');
      return;
    }
    if (act === 'bank-page') { bank.page = Number(t.getAttribute('data-p')) || 1; renderBankList(); return; }
    if (act === 'bank-reset') {
      bank.kw = ''; bank.type = ''; bank.topic = ''; bank.year = ''; bank.stage = ''; bank.page = 1;
      render();
      return;
    }
    if (act === 'export-data') {
      var blob = new Blob([JSON.stringify({ app: 'yanshu-study', version: 1, exportedAt: new Date().toISOString(), wrong: S.wrong, done: S.done, log: S.log, sessions: S.sessions }, null, 1)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url; a.download = '糖醋排骨数学-学习记录.json';
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      toast('已导出学习记录');
      return;
    }
    if (act === 'import-data') { var inp = document.getElementById('import-file'); if (inp) inp.click(); return; }
    if (act === 'reset-data') {
      if (!confirm('确定清空全部学习记录（作答日志、错题、进度）吗？此操作不可恢复。')) return;
      S = fresh(); save(); toast('已清空全部记录'); render();
      return;
    }
  });

  // 键盘：错题本/试卷等非 quiz 页面不处理；输入框回车不触发
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') {
      var t = e.target;
      if (t && t.getAttribute && (t.getAttribute('role') === 'button' || t.getAttribute('role') === 'tab') && t.getAttribute('data-act')) {
        e.preventDefault();
        t.click();
      }
    }
  });

  window.addEventListener('hashchange', function () { render(true); });

  document.querySelectorAll('#subject-switch button').forEach(function (b) {
    b.addEventListener('click', function () { switchSubject(b.getAttribute('data-subject')); });
  });

  /* 首次进入：没有 hash 时回到首页 */
  if (!location.hash || location.hash === '#' || location.hash === '#/') location.hash = '#/home';
  render(true);
})();
