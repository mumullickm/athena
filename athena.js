(function () {
  var canvas = document.getElementById('athena-canvas');
  var ctx = canvas.getContext('2d');
  var feed = document.getElementById('feed');
  var feedForm = document.getElementById('feedForm');
  var feedText = document.getElementById('feedText');

  var FILES = [
    'auth/session.ts', 'api/routes.py', 'components/Chart.tsx',
    'db/migrations/003_index.sql', 'lib/cache.rs', 'workers/queue.go',
    'styles/tokens.css', 'tests/agent.spec.ts', 'scripts/deploy.sh',
    'lib/parser.rs', 'components/Feed.tsx', 'api/webhook.ts',
    'utils/retry.ts', 'db/seed.sql', 'workers/notify.go', 'lib/logger.ts'
  ];

  var HUBS = [
    { key: 'prefrontal',   name: 'Prefrontal',     color: '#E8A54C', x: 0.50, y: 0.13, count: 142, rate: 2.4 },
    { key: 'language',     name: 'Language',       color: '#E8615C', x: 0.78, y: 0.22, count: 210, rate: 3.4 },
    { key: 'hippocampus',  name: 'Hippocampus',    color: '#5B8DEF', x: 0.86, y: 0.44, count: 88,  rate: 1.2 },
    { key: 'sensory',      name: 'Sensory Cortex', color: '#4FD1E8', x: 0.82, y: 0.69, count: 104, rate: 1.8 },
    { key: 'motor',        name: 'Motor Cortex',   color: '#6FCF7A', x: 0.70, y: 0.85, count: 132, rate: 2.0 },
    { key: 'cerebellum',   name: 'Cerebellum',     color: '#E87FC0', x: 0.30, y: 0.85, count: 76,  rate: 1.1 },
    { key: 'feature',      name: 'Feature Layer',  color: '#E8D34C', x: 0.18, y: 0.69, count: 96,  rate: 1.6 },
    { key: 'association',  name: 'Association',    color: '#9B7FE0', x: 0.14, y: 0.44, count: 154, rate: 2.8 },
    { key: 'concept',      name: 'Concept Layer',  color: '#6BC5BD', x: 0.22, y: 0.22, count: 128, rate: 2.1 }
  ];

  var KEYWORDS = {
    prefrontal:  ['plan', 'decide', 'should', 'goal', 'priority', 'strategy', 'choice', 'choose'],
    language:    ['write', 'code', 'say', 'word', 'text', 'translate', 'name', 'call', 'speak'],
    hippocampus: ['remember', 'recall', 'forget', 'note', 'memory', 'birthday', 'before', 'history'],
    sensory:     ['read', 'see', 'look', 'file', 'watch', 'listen', 'image', 'screenshot', 'hear'],
    motor:       ['fix', 'run', 'deploy', 'build', 'execute', 'click', 'move', 'do', 'ship'],
    cerebellum:  ['balance', 'refine', 'polish', 'adjust', 'tune', 'coordinate', 'smooth', 'clean'],
    feature:     ['add', 'feature', 'new', 'create', 'want', 'need', 'idea', 'wish'],
    association: ['because', 'why', 'connect', 'relate', 'link', 'similar', 'pattern', 'since'],
    concept:     ['understand', 'concept', 'meaning', 'explain', 'define', 'what is', 'think']
  };

  var LEAVES_PER_HUB = 20;
  var MAX_PULSES = 10;
  var BASE_R = 0.15;
  var size = canvas.width;
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var core = { x: 0.5, y: 0.5 };
  var pulses = [];
  var lastSpawn = 0;
  var spawnGap = 550;
  var startedAt = performance.now();
  var labelFont = '"Saira", sans-serif';

  document.fonts.load('10px "Geist Pixel Square"').then(function () {
    labelFont = '"Geist Pixel Square", "Saira", sans-serif';
  });

  function resize() {
    var rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    size = canvas.width;
  }
  window.addEventListener('resize', resize);
  resize();

  function px(fx, fy) {
    return { x: fx * size, y: fy * size };
  }

  HUBS.forEach(function (hub) {
    hub.angle = Math.atan2(hub.y - core.y, hub.x - core.x);
    hub.leaves = [];
    for (var i = 0; i < LEAVES_PER_HUB; i++) {
      var jx = hub.x + (Math.random() - 0.5) * 0.11;
      var jy = hub.y + (Math.random() - 0.5) * 0.11;
      var bow = (Math.random() - 0.5) * 0.5;
      hub.leaves.push({
        fx: jx, fy: jy, bow: bow,
        phase: Math.random() * Math.PI * 2,
        speed: 0.4 + Math.random() * 0.5,
        r: 0.8 + Math.random() * 1.1,
        flashAt: 0
      });
    }
  });

  function curvePoint(a, ctrl, b, t) {
    var u = 1 - t;
    return {
      x: u * u * a.x + 2 * u * t * ctrl.x + t * t * b.x,
      y: u * u * a.y + 2 * u * t * ctrl.y + t * t * b.y
    };
  }

  function controlPoint(a, b, bow) {
    var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    var dx = b.x - a.x, dy = b.y - a.y;
    return { x: mx - dy * bow, y: my + dx * bow };
  }

  function hexToRgba(hex, alpha) {
    var r = parseInt(hex.slice(1, 3), 16);
    var g = parseInt(hex.slice(3, 5), 16);
    var b = parseInt(hex.slice(5, 7), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + alpha + ')';
  }

  function fmtTime(ms) {
    var s = Math.floor(ms / 1000);
    var m = Math.floor(s / 60);
    s = s % 60;
    return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
  }

  function buildFeedLine(keyword, keywordColor, restText) {
    var el = document.createElement('div');
    el.className = 'line';
    var t = document.createElement('span');
    t.className = 't';
    t.textContent = fmtTime(performance.now() - startedAt);
    var k = document.createElement('span');
    k.className = 'k';
    k.style.color = keywordColor;
    k.textContent = keyword;
    el.appendChild(t);
    el.appendChild(k);
    el.appendChild(document.createTextNode(' ' + restText));
    return el;
  }

  function pushFeed(el) {
    feed.insertBefore(el, feed.firstChild);
    while (feed.children.length > 8) feed.removeChild(feed.lastChild);
  }

  function bumpHub(hub, boost) {
    hub.count += Math.random() < (boost ? 0.9 : 0.5) ? (boost ? 2 : 1) : 0;
    hub.rate = Math.max(0.4, hub.rate + (Math.random() - 0.45) * (boost ? 0.4 : 0.15));
    var el = document.querySelector('.hub[data-hub="' + hub.key + '"]');
    if (!el) return;
    el.querySelector('.hub-stat .n').textContent = hub.count;
    el.querySelector('.hub-stat .rate').textContent = hub.rate.toFixed(1) + 'k';
  }

  function spawnPulse(now) {
    if (pulses.length >= MAX_PULSES) return;
    var hub = HUBS[Math.floor(Math.random() * HUBS.length)];
    var leaf = hub.leaves[Math.floor(Math.random() * hub.leaves.length)];
    pulses.push({ hub: hub, leaf: leaf, start: now, duration: 650 + Math.random() * 550 });
    bumpHub(hub, false);
    var file = FILES[Math.floor(Math.random() * FILES.length)];
    pushFeed(buildFeedLine(hub.name.toLowerCase(), hub.color, '→ ' + file));
  }

  function matchHub(text) {
    var t = text.toLowerCase();
    var best = null, bestScore = 0;
    HUBS.forEach(function (hub) {
      var kws = KEYWORDS[hub.key] || [];
      var score = 0;
      kws.forEach(function (kw) { if (t.indexOf(kw) !== -1) score++; });
      if (score > bestScore) { bestScore = score; best = hub; }
    });
    return best || HUBS[Math.floor(Math.random() * HUBS.length)];
  }

  function feedBrain(text) {
    var hub = matchHub(text);
    var leaf = hub.leaves[Math.floor(Math.random() * hub.leaves.length)];
    pulses.push({ hub: hub, leaf: leaf, start: performance.now(), duration: 950, manual: true });
    bumpHub(hub, true);
    pushFeed(buildFeedLine('you fed', hub.color, '"' + text + '" → ' + hub.name.toLowerCase()));
  }

  if (feedForm) {
    feedForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var text = feedText.value.trim().slice(0, 80);
      if (!text) return;
      feedBrain(text);
      feedText.value = '';
    });
  }

  function blobRadiusMul(angle, now) {
    var t = now / 1000;
    return 1 +
      0.16 * Math.sin(3 * angle + t * 0.35) +
      0.09 * Math.sin(5 * angle - t * 0.5) +
      0.06 * Math.sin(8 * angle + t * 0.7);
  }

  function blobPoint(angle, now) {
    var c = px(core.x, core.y);
    var r = BASE_R * size * blobRadiusMul(angle, now);
    return { x: c.x + Math.cos(angle) * r, y: c.y + Math.sin(angle) * r };
  }

  function drawCore(now) {
    var c = px(core.x, core.y);
    var N = 56;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    var halo = ctx.createRadialGradient(c.x, c.y, BASE_R * size * 0.5, c.x, c.y, BASE_R * size * 2.1);
    halo.addColorStop(0, 'rgba(130,175,255,0.30)');
    halo.addColorStop(1, 'rgba(130,175,255,0)');
    ctx.beginPath();
    ctx.arc(c.x, c.y, BASE_R * size * 2.1, 0, Math.PI * 2);
    ctx.fillStyle = halo;
    ctx.fill();
    ctx.restore();

    ctx.beginPath();
    for (var i = 0; i <= N; i++) {
      var angle = (i / N) * Math.PI * 2;
      var p = blobPoint(angle, now);
      if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y);
    }
    ctx.closePath();
    var grad = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, BASE_R * size * 1.3);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.38, 'rgba(185,213,255,0.88)');
    grad.addColorStop(0.72, 'rgba(95,145,230,0.55)');
    grad.addColorStop(1, 'rgba(60,100,200,0)');
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.4 * dpr;
    ctx.beginPath();
    var segs = 12;
    for (var s = 0; s <= segs; s++) {
      var tt = s / segs;
      var yy = c.y + (tt - 0.5) * BASE_R * size * 1.6;
      var wob = Math.sin(tt * Math.PI * 2 + now / 700) * BASE_R * size * 0.1;
      var xx = c.x + wob;
      if (s === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawHubEdges(hub, now) {
    var originPx = blobPoint(hub.angle, now);
    ctx.lineWidth = 0.8 * dpr;
    hub.leaves.forEach(function (leaf) {
      var leafPx = px(leaf.fx, leaf.fy);
      var ctrl = controlPoint(originPx, leafPx, leaf.bow);
      var breathe = 0.14 + 0.09 * Math.sin(now / 900 * leaf.speed + leaf.phase);
      ctx.strokeStyle = hexToRgba(hub.color, breathe);
      ctx.beginPath();
      ctx.moveTo(originPx.x, originPx.y);
      ctx.quadraticCurveTo(ctrl.x, ctrl.y, leafPx.x, leafPx.y);
      ctx.stroke();

      var flashAlpha = leaf.flashAt && now - leaf.flashAt < 400 ? 1 - (now - leaf.flashAt) / 400 : 0;
      var r = (leaf.r + flashAlpha * 2.2) * dpr;
      ctx.beginPath();
      ctx.arc(leafPx.x, leafPx.y, r, 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(hub.color, 0.45 + flashAlpha * 0.5);
      ctx.fill();
    });
  }

  function drawPulses(now) {
    for (var i = pulses.length - 1; i >= 0; i--) {
      var p = pulses[i];
      var t = (now - p.start) / p.duration;
      if (t >= 1) {
        p.leaf.flashAt = now;
        pulses.splice(i, 1);
        continue;
      }
      var originPx = blobPoint(p.hub.angle, now);
      var leafPx = px(p.leaf.fx, p.leaf.fy);
      var ctrl = controlPoint(originPx, leafPx, p.leaf.bow);
      var pos = curvePoint(originPx, ctrl, leafPx, t);
      var r = (p.manual ? 4.2 : 3) * dpr;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r * (p.manual ? 3 : 2.2), 0, Math.PI * 2);
      ctx.fillStyle = hexToRgba(p.hub.color, p.manual ? 0.32 : 0.22);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, r, 0, Math.PI * 2);
      ctx.fillStyle = '#EEF2FA';
      ctx.fill();
    }
  }

  function frame(now) {
    ctx.clearRect(0, 0, size, size);
    drawCore(now);
    HUBS.forEach(function (hub) { drawHubEdges(hub, now); });
    drawPulses(now);

    if (now - lastSpawn > spawnGap) {
      lastSpawn = now;
      spawnGap = 450 + Math.random() * 500;
      spawnPulse(now);
    }

    requestAnimationFrame(frame);
  }

  requestAnimationFrame(frame);
})();
