(() => {
  const key = 'onlyoffice-local-theme';
  let theme = 'light';
  try {
    if (localStorage.getItem(key) === 'dark') theme = 'dark';
  } catch {}
  document.documentElement.dataset.theme = theme;

  document.addEventListener('DOMContentLoaded', () => {
    const button = document.getElementById('toggle-theme');
    const icon = document.getElementById('theme-icon');
    function render() {
      const label = theme === 'dark' ? 'Usar tema claro' : 'Usar tema escuro';
      button.title = label;
      button.setAttribute('aria-label', label);
      icon.setAttribute('href', `/components/quill/icons.svg#${theme === 'dark' ? 'sun' : 'moon'}`);
    }
    button.onclick = () => {
      theme = theme === 'dark' ? 'light' : 'dark';
      document.documentElement.dataset.theme = theme;
      try { localStorage.setItem(key, theme); } catch {}
      render();
    };
    render();
  }, { once: true });
})();
