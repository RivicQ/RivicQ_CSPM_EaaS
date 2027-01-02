/* RivicQ marketing — nebula identity only. Light theme is not offered. */
(function () {
  var STORAGE_ITEM = 'rivicq.theme';
  try { localStorage.setItem(STORAGE_ITEM, 'dark'); } catch (e) { /* ignore */ }
  document.documentElement.setAttribute('data-theme', 'dark');
  document.querySelectorAll('.theme-toggle').forEach(function (btn) {
    btn.setAttribute('hidden', 'true');
    btn.style.display = 'none';
  });
})();
