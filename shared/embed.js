/* NullTools – a page shown inside the game's overlay (?embed=1): Esc asks the overlay to close. */
(function () {
  if (!new URLSearchParams(location.search).has('embed')) return;
  document.documentElement.classList.add('nt-embed');
  addEventListener('keydown', (e) => { if (e.key === 'Escape') parent.postMessage({ nt: 'close' }, '*'); });
})();
