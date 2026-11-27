const motion = matchMedia('(prefers-reduced-motion: no-preference)');

const languageSwitch = document.querySelector('.language-switch');
const languageKey = 'junior-marra-language';
const localizedAttributes = {
  'data-en-alt': 'alt',
  'data-en-content': 'content',
  'data-en-label': 'aria-label',
  'data-en-role': 'aria-roledescription',
};
const localizedText = [...document.querySelectorAll('[data-en]')].map(element => ({
  element,
  pt: element.textContent,
  en: element.dataset.en,
}));
const attributeTranslations = Object.entries(localizedAttributes).flatMap(([source, attribute]) =>
  [...document.querySelectorAll(`[${source}]`)].map(element => ({
    element, attribute, pt: element.getAttribute(attribute), en: element.getAttribute(source),
  })),
);
for (const link of document.querySelectorAll('a[data-en-message]')) {
  const destination = new URL(link.href);
  destination.searchParams.set('text', link.dataset.enMessage);
  attributeTranslations.push({ element: link, attribute: 'href', pt: link.href, en: destination.href });
}

function setLanguage(language) {
  document.documentElement.lang = language === 'en' ? 'en' : 'pt-BR';
  languageSwitch.setAttribute('aria-pressed', String(language === 'en'));
  for (const entry of localizedText) entry.element.textContent = entry[language];
  for (const entry of attributeTranslations) entry.element.setAttribute(entry.attribute, entry[language]);
  document.dispatchEvent(new Event('site-language-change'));
}

let savedLanguage = 'pt';
try {
  if (localStorage.getItem(languageKey) === 'en') savedLanguage = 'en';
} catch { /* The switch still works when storage is unavailable. */ }
setLanguage(savedLanguage);
languageSwitch.hidden = false;
languageSwitch.addEventListener('click', () => {
  const language = document.documentElement.lang === 'en' ? 'pt' : 'en';
  setLanguage(language);
  try {
    localStorage.setItem(languageKey, language);
  } catch { /* The current page already uses the new language. */ }
});

function countMetrics(grid) {
  const formatter = new Intl.NumberFormat(document.documentElement.lang);
  const counters = [...grid.querySelectorAll('.metric-value strong')].map(element => {
    const finalText = element.textContent.trim();
    const accessibleValue = document.createElement('span');
    accessibleValue.className = 'metric-final';
    accessibleValue.textContent = finalText;
    element.before(accessibleValue);
    element.setAttribute('aria-hidden', 'true');
    element.style.minInlineSize = `${finalText.length}ch`;
    element.textContent = '0';
    return { element, target: Number(finalText), current: 0 };
  });

  function start() {
    const reduced = !motion.matches;
    const duration = reduced ? 1200 : 3000;
    const stagger = duration / 5;
    let startedAt;

    function tick(now) {
      startedAt ??= now;
      const elapsed = now - startedAt;
      const finish = !reduced && !motion.matches;

      counters.forEach((counter, index) => {
        const progress = finish ? 1 : Math.max(0, Math.min((elapsed - index * stagger) / duration, 1));
        const time = reduced ? Math.floor(progress * 4) / 4 : progress;
        const eased = time * time * (3 - 2 * time);
        const current = Math.round(counter.target * eased);
        if (current === counter.current) return;
        counter.element.textContent = formatter.format(current);
        counter.current = current;
      });

      if (!finish && elapsed < duration + stagger * (counters.length - 1)) requestAnimationFrame(tick);
    }

    requestAnimationFrame(tick);
  }

  if (!('IntersectionObserver' in window)) {
    start();
    return;
  }

  const observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    observer.disconnect();
    start();
  }, { threshold: .25 });
  observer.observe(grid);
}

document.querySelectorAll('.metric-grid').forEach(countMetrics);

if (motion.matches && 'IntersectionObserver' in window) {
  const pending = document.querySelectorAll('main > section:not(.hero), .site-footer');
  const reveal = new IntersectionObserver((entries, observer) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      const section = entry.target;
      observer.unobserve(section);
      if (!motion.matches) {
        section.classList.remove('awaiting-reveal');
        continue;
      }
      section.addEventListener('animationend', clearReveal);
      section.addEventListener('animationcancel', clearReveal);
      section.classList.replace('awaiting-reveal', 'is-revealing');
    }
  });

  function clearReveal(event) {
    if (event.animationName !== 'section-reveal' || event.target !== event.currentTarget) return;
    const section = event.currentTarget;
    section.classList.remove('is-revealing');
    section.removeEventListener('animationend', clearReveal);
    section.removeEventListener('animationcancel', clearReveal);
  }

  for (const section of pending) {
    section.classList.add('awaiting-reveal');
    reveal.observe(section);
  }
}

function showCoverStatus(image) {
  image.hidden = true;
  image.nextElementSibling.hidden = false;
}

for (const image of document.querySelectorAll('[data-cover]')) {
  image.addEventListener('error', () => showCoverStatus(image), { once: true });
  if (image.complete && image.naturalWidth === 0) showCoverStatus(image);
}

const precisePointer = matchMedia('(hover: hover) and (pointer: fine)');

const portraitFrame = document.querySelector('.portrait-frame');
const portrait = portraitFrame.querySelector('.portrait');

function resetPortrait() {
  portrait.style.removeProperty('--portrait-turn');
  portrait.style.removeProperty('--portrait-roll');
}

portraitFrame.addEventListener('pointermove', event => {
  if (!motion.matches || !precisePointer.matches || event.pointerType === 'touch') return;
  const { left, width } = portraitFrame.getBoundingClientRect();
  const side = Math.max(-1, Math.min(1, 2 * (event.clientX - left) / width - 1));
  portrait.style.setProperty('--portrait-turn', `${side * 17}deg`);
  portrait.style.setProperty('--portrait-roll', `${side * 3}deg`);
}, { passive: true });
portraitFrame.addEventListener('pointerleave', resetPortrait);
portraitFrame.addEventListener('pointercancel', resetPortrait);
motion.addEventListener('change', resetPortrait);
precisePointer.addEventListener('change', resetPortrait);

document.querySelectorAll('a.project').forEach(card => {
  const cover = card.querySelector('.project-cover');
  let frame = 0;
  let pointerX = 0;
  let pointerY = 0;

  function updateParallax() {
    frame = 0;
    const bounds = cover.getBoundingClientRect();
    const centerX = bounds.left + bounds.width / 2;
    const centerY = bounds.top + bounds.height / 2;
    const offsetX = Math.max(-4, Math.min(4, (pointerX - centerX) * .03));
    const offsetY = Math.max(-3, Math.min(3, (pointerY - centerY) * .03));
    cover.style.setProperty('--project-x', `${offsetX}px`);
    cover.style.setProperty('--project-y', `${offsetY}px`);
  }

  function resetParallax() {
    cancelAnimationFrame(frame);
    frame = 0;
    cover.style.removeProperty('--project-x');
    cover.style.removeProperty('--project-y');
  }

  card.addEventListener('pointermove', event => {
    if (!precisePointer.matches || !motion.matches || event.pointerType === 'touch') return;
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (!frame) frame = requestAnimationFrame(updateParallax);
  }, { passive: true });

  card.addEventListener('pointerleave', resetParallax);
  card.addEventListener('pointercancel', resetParallax);
  motion.addEventListener('change', resetParallax);
  precisePointer.addEventListener('change', resetParallax);
});

function setupClientCarousel(carousel) {
  const grid = carousel.querySelector('.client-grid');
  const cards = [...grid.children];
  const controls = carousel.querySelector('.client-controls');
  const previous = carousel.querySelector('[data-client-prev]');
  const next = carousel.querySelector('[data-client-next]');
  const status = carousel.querySelector('.client-status');
  const names = cards.map(card => card.querySelector('.client-caption').textContent.trim());
  const dots = cards.map(() => {
    const dot = document.createElement('span');
    dot.className = 'client-dot';
    return dot;
  });
  carousel.querySelector('.client-dots').append(...dots);
  carousel.classList.add('is-ready');
  controls.hidden = false;

  const count = cards.length;
  const wrap = index => (index + count) % count;
  let center = 0;
  let hovered = null;
  let cardWidth = 0;
  let half = 1;
  let spacing = 0;
  let touchStart = null;
  let suppressClick = false;

  function render(initial = false) {
    cardWidth = cards[0].offsetWidth;
    const space = grid.clientWidth / cardWidth;
    half = space >= 3.6 ? 3 : space >= 2.8 ? 2 : 1;
    if (initial && half > 1) center = half;

    const inset = cardWidth * (half === 1 ? 1.08 : 1.29);
    spacing = Math.min(cardWidth * .8, Math.max(0, grid.clientWidth - inset) / (2 * half));
    const turn = half === 1 ? 12 : 6;
    const offsetFromCenter = index => {
      const offset = wrap(index - center);
      return offset > count / 2 ? offset - count : offset;
    };
    const hoveredOffset = hovered === null ? null : offsetFromCenter(hovered);

    cards.forEach((card, index) => {
      const offset = offsetFromCenter(index);
      const distance = Math.abs(offset);
      const visible = distance <= half;
      const slot = Math.max(-half - 1, Math.min(half + 1, offset));
      const depth = Math.abs(slot) / half;
      const raised = index === hovered && visible;
      const push = hoveredOffset === null ? 0 : raised
        ? -Math.sign(slot) * Math.min(22, spacing * .24)
        : Math.sign(slot - hoveredOffset) * 15 / Math.max(1, Math.abs(slot - hoveredOffset));
      card.classList.toggle('is-visible', visible);
      card.inert = !visible;
      card.style.setProperty('--fan-x', `${slot * spacing + push}px`);
      card.style.setProperty('--fan-y', `${raised ? -13 : Math.min(depth * depth * 24, 34)}px`);
      card.style.setProperty('--fan-turn', `${raised ? slot * 1.3 : slot * turn}deg`);
      card.style.setProperty('--fan-scale', String(raised ? 1.04 : Math.max(.7, 1 - depth * .14)));
      card.style.setProperty('--fan-depth', String(raised ? 22 : 10 - distance));
    });
  }

  function updatePosition() {
    dots.forEach((dot, index) => dot.classList.toggle('is-current', index === center));
    const of = document.documentElement.lang === 'en' ? 'of' : 'de';
    status.textContent = `${names[center]}, ${center + 1} ${of} ${count}`;
  }

  function select(index) {
    const focusInGrid = grid.contains(document.activeElement);
    center = wrap(index);
    hovered = null;
    render();
    updatePosition();
    if (focusInGrid) (cards[center].querySelector('a') ?? next).focus({ preventScroll: true });
  }

  previous.addEventListener('click', () => select(center - 1));
  next.addEventListener('click', () => select(center + 1));
  carousel.addEventListener('keydown', event => {
    const target = { ArrowLeft: center - 1, ArrowRight: center + 1, Home: 0, End: count - 1 }[event.key];
    if (target === undefined || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    select(target);
  });

  grid.addEventListener('pointermove', event => {
    if (!precisePointer.matches || event.pointerType !== 'mouse') return;
    const bounds = grid.getBoundingClientRect();
    const x = event.clientX - (bounds.left + bounds.width / 2);
    const y = event.clientY - bounds.top;
    const beyondCenter = Math.max(0, Math.abs(x) - cardWidth / 2);
    // Each portrait keeps its original hover area while the visible cards rise and overlap.
    const inFan = spacing > 0 && beyondCenter <= spacing * half && y >= 12 && y <= bounds.height - 12;
    const slot = Math.sign(x) * Math.ceil(beyondCenter / (spacing || 1));
    const index = inFan ? wrap(center + slot) : null;
    if (index === hovered) return;
    hovered = index;
    render();
  });
  grid.addEventListener('pointerleave', () => {
    if (hovered === null) return;
    hovered = null;
    render();
  });
  grid.addEventListener('pointerdown', event => {
    suppressClick = false;
    if (event.pointerType === 'touch') touchStart = event;
  });
  grid.addEventListener('pointerup', event => {
    if (!touchStart || event.pointerId !== touchStart.pointerId) return;
    const x = event.clientX - touchStart.clientX;
    const y = event.clientY - touchStart.clientY;
    touchStart = null;
    if (Math.abs(x) < 38 || Math.abs(x) <= Math.abs(y) * 1.25) return;
    suppressClick = true;
    select(center - Math.sign(x));
  });
  grid.addEventListener('pointercancel', () => { touchStart = null; });
  grid.addEventListener('click', event => {
    if (suppressClick && event.detail) event.preventDefault();
    suppressClick = false;
  }, true);

  if (motion.matches && 'IntersectionObserver' in window) {
    carousel.classList.add('is-staged');
    const entrance = new IntersectionObserver(([entry], observer) => {
      if (!entry.isIntersecting) return;
      carousel.classList.remove('is-staged');
      observer.disconnect();
    }, { threshold: .2 });
    entrance.observe(grid);
  }

  render(true);
  updatePosition();
  document.addEventListener('site-language-change', updatePosition);
  window.addEventListener('resize', () => render());
  motion.addEventListener('change', () => {
    hovered = null;
    render();
  });
}

document.querySelectorAll('[data-client-carousel]').forEach(setupClientCarousel);

const email = document.querySelector('.email-item');
email?.addEventListener('keydown', event => {
  if (event.key === 'Escape') email.open = false;
});
