
(function () {
  'use strict';
  const assets = /* GRID_DIALOG_ASSETS */ null;

  function bindTheme(element, render) {
    function update() {
      element.dataset.theme = Common.UI.Themes.isDarkTheme() ? 'dark' : 'light';
      render();
    }
    update();
    Common.NotificationCenter.on('uitheme:changed', update);
    return function () { Common.NotificationCenter.off('uitheme:changed', update); };
  }

  function open(connection, checkbox) {
    if (!document.getElementById('onlyoffice-local-grid-font')) {
      const font = document.createElement('style');
      font.id = 'onlyoffice-local-grid-font';
      font.textContent = assets.font;
      document.head.appendChild(font);
    }
    const win = new Common.UI.Window({ title: 'Linhas de grade', width: 482, height: 'auto',
      header: false, buttons: [], cls: 'modal-dlg local-grid-window',
      tpl: '<div class="local-grid-shadow"></div>',
      onprimary: function () { form.requestSubmit(); return false; }
    });
    win.render();
    win.getChild().css({ border: 0, background: 'transparent', padding: 0, boxShadow: 'none' }).hide();
    win.getChild().find('.body').css({ padding: 0, margin: 0 });
    const shadow = win.getChild().find('.local-grid-shadow')[0].attachShadow({ mode: 'open' });
    shadow.innerHTML = '<style>' + assets.css + '</style>' + assets.icons + assets.markup;
    shadow.querySelectorAll('use').forEach(function (icon) {
      const name = icon.getAttribute('href').split('#')[1];
      icon.setAttribute('href', '#' + name);
    });

  const grid = window.OnlyofficeLocalGrid;
  const root = shadow.querySelector('.grid-dialog');
  const PAGE = connection.getPage();
  const SIZE = { width: 198, height: 280 };
  const INITIAL = connection.getOptions();
  const KEYS = Object.keys(INITIAL);

  const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2, useGrouping: false });
  const fmt = (n) => decimal.format(n);
  const pointPrecision = 0.05;
  const range = (min, max, step, unit) => {
    const limit = { min, max, step, unit, precision: unit ? pointPrecision : 1 };
    limit.message = unit
      ? `Use de ${fmt(min)} a ${fmt(max)} pt, em passos de ${fmt(limit.precision)}.`
      : `Use um número inteiro de ${min} a ${max}.`;
    return limit;
  };
  const LIMITS = {
    horizontal: range(0.5, 2000, 0.5, true),
    vertical: range(0.5, 2000, 0.5, true),
    originX: range(0, 2000, pointPrecision, true),
    originY: range(0, 2000, pointPrecision, true),
    verticalEvery: range(1, 127, 1, false),
    horizontalEvery: range(1, 127, 1, false)
  };

  const $ = (id) => shadow.getElementById(id);

  const form = $('grid-form');
  const canvas = $('id_viewer');
  const settings = $('grid-settings');
  const status = $('grid-status');
  const field = (key) => form.elements.namedItem(key);

  let committed = pick(INITIAL);
  let draft = { ...committed };

  function pick(source) {
    const values = {};
    for (const key of KEYS) {
      const value = source && source[key] !== undefined ? source[key] : INITIAL[key];
      values[key] = typeof INITIAL[key] === 'boolean' ? Boolean(value) : Number(value);
    }
    return values;
  }

  function check(options) {
    if (!grid || typeof grid.validate !== 'function') return { value: options };
    let result;
    try { result = grid.validate({ ...options }); } catch { return { error: 'Revise os valores da grade.' }; }
    if (result === true || result === undefined) return { value: options };
    if (!result || result.valid === false || result.ok === false || (Array.isArray(result.errors) && result.errors.length)) {
      const key = result && (result.field || result.key);
      return { error: LIMITS[key] ? LIMITS[key].message : 'Revise os valores da grade.', key };
    }
    const normalized = result.options || result.value || result;
    return { value: pick({ ...options, ...(typeof normalized === 'object' ? normalized : null) }) };
  }

  function parse(key) {
    const limit = LIMITS[key];
    const raw = field(key).value.trim().replace(',', '.');
    const value = raw === '' ? NaN : Number(raw);
    if (!Number.isFinite(value)) return { error: 'Informe um número.' };
    const steps = value / limit.precision;
    if (value < limit.min || value > limit.max || Math.abs(steps - Math.round(steps)) > 1e-7) return { error: limit.message };
    return { value };
  }

  function describe(key, value) {
    const el = field(key);
    el.setAttribute('aria-valuenow', String(value));
    el.setAttribute('aria-valuetext', LIMITS[key].unit ? `${fmt(value)} pontos` : fmt(value));
  }

  function showError(key, message) {
    const el = field(key);
    $(`${el.id}-error`).textContent = message || '';
    if (message) el.setAttribute('aria-invalid', 'true');
    else el.removeAttribute('aria-invalid');
  }

  function setStatus(text, tone) {
    status.textContent = text;
    if (tone) status.dataset.tone = tone;
    else delete status.dataset.tone;
  }

  function setField(key, value) {
    const el = field(key);
    if (el.type === 'checkbox') { el.checked = value; return; }
    el.value = fmt(value);
    describe(key, value);
    showError(key, '');
  }

  function fill(values) {
    draft = { ...values };
    KEYS.forEach((key) => setField(key, draft[key]));
    setStatus('');
    sync();
  }

  function syncSteppers() {
    for (const key in LIMITS) {
      const input = field(key);
      const result = parse(key);
      const value = result.error ? draft[key] : result.value;
      const buttons = input.closest('.numeric-stepper').querySelectorAll('button');
      buttons[0].disabled = input.matches(':disabled') || value >= LIMITS[key].max;
      buttons[1].disabled = input.matches(':disabled') || value <= LIMITS[key].min;
    }
  }

  function sync() {
    settings.disabled = !draft.enabled;
    field('originX').disabled = field('originY').disabled = draft.useMargins;
    field('verticalEvery').disabled = !draft.showVertical;
    field('horizontalEvery').disabled = !draft.showHorizontal;
    for (const key in LIMITS) {
      if (field(key).matches(':disabled') && parse(key).error) setField(key, draft[key]);
    }
    syncSteppers();
    summarize();
    render();
  }

  function summarize() {
    const main = $('summary-main');
    if (!draft.enabled) {
      main.textContent = 'Grade desligada';
      return;
    }
    main.textContent = `${fmt(draft.horizontal)} × ${fmt(draft.vertical)} pt`;
  }

  function isDark() {
    return root.dataset.theme === 'dark';
  }

  function render() {
    const ratio = window.devicePixelRatio || 1;
    canvas.style.width = `${SIZE.width}px`;
    canvas.style.height = `${SIZE.height}px`;
    canvas.width = Math.round(SIZE.width * ratio);
    canvas.height = Math.round(SIZE.height * ratio);
    const context = canvas.getContext('2d');
    context.fillStyle = getComputedStyle(canvas).backgroundColor;
    context.fillRect(0, 0, canvas.width, canvas.height);
    if (!grid || typeof grid.draw !== 'function') return;
    const checked = check(draft);
    if (checked.error) return;
    try {
      grid.draw(context, PAGE, 0, 0, canvas.width, canvas.height, checked.value, isDark());
    } catch {
      setStatus('Não foi possível atualizar a prévia.', 'error');
    }
  }

  form.addEventListener('input', (event) => {
    const el = event.target;
    const key = el.name;
    if (!KEYS.includes(key)) return;
    if (status.textContent) setStatus('');
    if (el.type === 'checkbox') {
      draft[key] = el.checked;
      sync();
      return;
    }
    const result = parse(key);
    if (result.error) {
      if (el.hasAttribute('aria-invalid')) showError(key, result.error);
      return;
    }
    draft[key] = result.value;
    describe(key, result.value);
    showError(key, '');
    syncSteppers();
    summarize();
    render();
  });

  form.addEventListener('change', (event) => {
    const key = event.target.name;
    if (!LIMITS[key]) return;
    const result = parse(key);
    showError(key, result.error);
    if (!result.error) event.target.value = fmt(result.value);
  });

  function stepValue(key, direction) {
    const input = field(key);
    if (input.matches(':disabled')) return;
    const limit = LIMITS[key];
    const current = parse(key);
    const base = current.error ? draft[key] : current.value;
    const next = (Math.round(base / limit.step) + direction) * limit.step;
    input.value = fmt(Math.min(limit.max, Math.max(limit.min, Number(next.toFixed(2)))));
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }

  form.addEventListener('mousedown', (event) => {
    if (event.target.closest('.numeric-stepper-actions button')) event.preventDefault();
  });

  form.addEventListener('click', (event) => {
    const button = event.target.closest('.numeric-stepper-actions button');
    if (button && !button.disabled) stepValue(button.dataset.key, Number(button.dataset.direction));
  });

  form.addEventListener('keydown', (event) => {
    const key = event.target.name;
    if (!LIMITS[key] || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    stepValue(key, event.key === 'ArrowUp' ? 1 : -1);
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const invalid = [];
    for (const key in LIMITS) {
      if (field(key).matches(':disabled')) continue;
      const result = parse(key);
      showError(key, result.error);
      if (result.error) invalid.push(key);
      else draft[key] = result.value;
    }
    if (invalid.length) {
      setStatus(invalid.length === 1 ? 'Corrija o campo destacado.' : `Corrija os ${invalid.length} campos destacados.`, 'error');
      field(invalid[0]).focus();
      return;
    }
    const result = check(draft);
    if (result.error) {
      if (LIMITS[result.key] && !field(result.key).matches(':disabled')) {
        showError(result.key, result.error);
        field(result.key).focus();
      }
      setStatus(result.error, 'error');
      return;
    }
    try {
      connection.apply(result.value);
      checkbox.setValue(result.value.enabled, true);
      win.close();
    } catch (error) { setStatus(error.message, 'error'); }
  });

  $('grid-restore').addEventListener('click', () => {
    fill(pick(grid && grid.defaults));
  });

  $('grid-cancel').addEventListener('click', () => win.close());
  $('grid-close').addEventListener('click', () => win.close());
  form.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); win.close(); }
    else if (event.key === 'Enter' && event.target.tagName === 'INPUT') {
      event.preventDefault(); event.stopPropagation(); form.requestSubmit();
    }
  });
  fill(committed);
  const releaseTheme = bindTheme(root, render);
  win.on('close', releaseTheme);
  win.show();
  win.onAppRepaint();
  $('grid-enabled').focus();
  }
  window.OnlyofficeLocalGridDialog = { open: open, bindTheme: bindTheme };
}());
