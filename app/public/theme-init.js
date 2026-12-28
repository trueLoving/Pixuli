// 首帧前按系统外观应用主题，避免闪烁；用户偏好在 settings hydrate 后再覆盖。
// 外链脚本以满足生产 CSP（禁止 inline script）
(function () {
  try {
    var dark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', dark ? '#1e1b4b' : '#7c6cf0');
  } catch (e) {}
})();
