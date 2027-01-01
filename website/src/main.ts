const LANG_KEY = 'pixuli-site-lang';
const THEME_KEY = 'pixuli-site-theme';

const COPY = {
  zh: {
    title: 'Pixuli — 本地优先的资源工作区',
    description:
      '文件放在本机工作区；需要对齐时再同步远程仓；要用时再打开图床、笔记或阅读。没有官方服务器。',
  },
  en: {
    title: 'Pixuli — A local-first workspace for your files',
    description:
      'Keep files in a local workspace, sync a remote repository when needed, then open image hosting, notes, or reading. No Pixuli server.',
  },
} as const;

function currentLang(): 'zh' | 'en' {
  return document.documentElement.dataset.lang === 'en' ? 'en' : 'zh';
}

function applyLang(lang: 'zh' | 'en'): void {
  document.documentElement.dataset.lang = lang;
  document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
  document.title = COPY[lang].title;
  const description = document.querySelector('meta[name="description"]');
  if (description) description.setAttribute('content', COPY[lang].description);
  const og = document.querySelector('meta[property="og:description"]');
  if (og) og.setAttribute('content', COPY[lang].description);
  localStorage.setItem(LANG_KEY, lang);
}

function applyTheme(mode: 'light' | 'dark'): void {
  const dark = mode === 'dark';
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  localStorage.setItem(THEME_KEY, mode);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#1e1b4b' : '#7c6cf0');
}

const langToggle = document.querySelector<HTMLButtonElement>('#lang-toggle');
langToggle?.addEventListener('click', () => {
  applyLang(currentLang() === 'zh' ? 'en' : 'zh');
});

const themeToggle = document.querySelector<HTMLButtonElement>('#theme-toggle');
themeToggle?.addEventListener('click', () => {
  const dark = document.documentElement.classList.contains('dark');
  applyTheme(dark ? 'light' : 'dark');
});
