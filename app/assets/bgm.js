// 背景音乐：Last Christmas（主页面 + 祝福页共用）
// 浏览器会拦截自动播放，所以进页先尝试 play()，被拦就等第一次点击再播。
(function () {
  var audio = new Audio('assets/bgm-last-christmas.mp3');
  audio.loop = true;
  audio.volume = 0.55;
  audio.preload = 'auto';

  // 喇叭按钮
  var btn = document.createElement('button');
  btn.id = 'bgmBtn';
  btn.type = 'button';
  btn.setAttribute('aria-label', '背景音乐');
  btn.innerHTML = '🔇';
  btn.style.cssText = [
    'position:fixed', 'right:16px', 'bottom:16px', 'z-index:90',
    'width:44px', 'height:44px', 'border-radius:50%', 'border:1px solid rgba(255,255,255,.25)',
    'background:rgba(8,20,36,.66)', 'color:#ffd76a', 'font-size:18px', 'cursor:pointer',
    'display:flex', 'align-items:center', 'justify-content:center',
    'backdrop-filter:blur(8px)', '-webkit-backdrop-filter:blur(8px)',
    'box-shadow:0 4px 16px rgba(0,0,0,.4)', 'line-height:1',
    'transition:transform .15s ease'
  ].join(';');
  btn.addEventListener('click', function () {
    if (audio.paused) {
      audio.play().then(function () { btn.innerHTML = '🔊'; }).catch(function () {});
    } else {
      audio.pause();
      btn.innerHTML = '🔇';
    }
  });
  document.body.appendChild(btn);

  var started = false;
  function start() {
    if (started) return;
    started = true;
    audio.play().then(function () {
      btn.innerHTML = '🔊';
    }).catch(function () {
      started = false;   // 被拦了，等用户点击
    });
  }

  // 进页先试一次
  setTimeout(start, 600);

  // 被拦的情况下，用户第一次点击/触摸页面就开始播放
  function kick() { start(); }
  document.addEventListener('pointerdown', kick, { once: true });
  document.addEventListener('keydown', kick, { once: true });
})();
