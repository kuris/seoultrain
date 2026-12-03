// Peaceful, hopeful cinematic quotes that drift gently across the screen in Director (screensaver) mode.

const QUOTES = [
  '잠시 멈춰 서도 괜찮습니다. 풍경은 여전히 흐르고 있으니까요.',
  '강물 위의 노을처럼, 오늘의 빛도 결국 당신 곁에 닿을 거예요.',
  '어두운 터널 끝에는 언제나 다시 열리는 하늘이 있습니다.',
  '빗소리가 창을 두드리는 밤에도, 열차는 묵묵히 내일로 달립니다.',
  '천천히 가도 좋습니다. 창밖의 계절은 서두르지 않으니까요.',
  '내리는 눈처럼 고요한 마음이 오늘 당신에게 머물기를.',
  '흔들리는 객실 안에서도, 우리는 결국 각자의 역에 닿게 됩니다.',
  '짙은 안개가 걷히면, 한강 너머의 불빛이 더 선명해집니다.',
  '지나간 역은 뒤로 두고, 이제 다가올 빛을 바라보세요.',
  '오늘 하루도 수고한 당신에게, 이 고요한 밤의 평화가 닿기를.',
  '비 온 뒤의 하늘이 가장 맑듯, 지금의 시간도 곧 맑아질 거예요.',
  '창가에 스치는 바람처럼, 무거운 마음도 잠시 내려놓으세요.',
  '어둠이 깊을수록, 강 건너 불빛은 더 따뜻하게 빛납니다.',
  '지금 달리는 이 순간도 언젠가 그리운 풍경이 될 거예요.',
];

export function createQuotes() {
  const el = document.createElement('div');
  el.id = 'gl-quote';
  el.innerHTML = '<p class="gl-quote-text"></p>';
  document.body.appendChild(el);
  const textEl = el.querySelector('.gl-quote-text');

  let active = false;
  let idx = Math.floor(Math.random() * QUOTES.length);
  let timer = 0;
  let hideTimer = 0;

  function showNext() {
    if (!active) return;
    textEl.textContent = QUOTES[idx % QUOTES.length];
    idx = (idx + 1 + Math.floor(Math.random() * 3)) % QUOTES.length;
    el.classList.remove('show');
    // Force reflow for smooth restart
    void el.offsetWidth;
    el.classList.add('show');

    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      el.classList.remove('show');
      if (active) {
        clearTimeout(timer);
        timer = setTimeout(showNext, 11000 + Math.random() * 5000);
      }
    }, 8500);
  }

  return {
    setDirector(on) {
      if (active === on) return;
      active = on;
      clearTimeout(timer);
      clearTimeout(hideTimer);
      el.classList.remove('show');
      if (on) {
        timer = setTimeout(showNext, 2600);
      }
    },
  };
}
