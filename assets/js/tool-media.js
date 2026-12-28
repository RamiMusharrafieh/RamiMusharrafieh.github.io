// Tool animations on the AI Tools page.
// Looping renders play silently only while they are on screen, and each has a
// pause button; with reduced motion set they wait for the visitor to press play.
// The film starts from one play button and then shows the browser's controls.
(() => {
  'use strict';
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  document.querySelectorAll('video[data-loop-video]').forEach(video => {
    const button = video.parentElement.querySelector('.tool-media-toggle');
    let onScreen = !('IntersectionObserver' in window);
    let paused = reduceMotion.matches;
    video.muted = true;

    const sync = () => {
      if (button) button.setAttribute('aria-pressed', String(paused));
      const run = onScreen && !paused && !document.hidden;
      if (run && video.paused) {
        const attempt = video.play();
        if (attempt) attempt.catch(() => { paused = true; if (button) button.setAttribute('aria-pressed', 'true'); });
      } else if (!run && !video.paused) {
        video.pause();
      }
    };

    if (button) {
      button.hidden = false;
      button.addEventListener('click', () => { paused = !paused; sync(); });
    }
    if (!onScreen) {
      new IntersectionObserver(entries => {
        onScreen = entries[entries.length - 1].isIntersecting;
        sync();
      }, {threshold: 0.35}).observe(video);
    }
    document.addEventListener('visibilitychange', sync);
    reduceMotion.addEventListener?.('change', event => { paused = event.matches; sync(); });
    sync();
  });

  document.querySelectorAll('video[data-film-video]').forEach(video => {
    const button = video.parentElement.querySelector('.tool-media-play');
    if (!button) return;
    const showCover = () => { video.controls = false; button.hidden = false; };
    const start = () => {
      button.hidden = true;
      video.controls = true;
      const attempt = video.play();
      if (attempt) attempt.catch(showCover);
    };
    showCover();
    button.addEventListener('click', start);
    video.addEventListener('play', () => { button.hidden = true; video.controls = true; });
    // Back to the cover frame at the end, ready to play again.
    video.addEventListener('ended', () => { video.load(); showCover(); });
  });
})();
