(function() {
  'use strict';
  var config = window.onlyofficeTemplatesConfig;
  var i18n;
  function t(key, values) { return i18n.t(key, values); }
  function errorText(error, fallback) {
    var code = error?.message || String(error);
    var keys = { FORBIDDEN: 'templates.forbidden', READ_FAILED: 'templates.readFailed', SAVE_ROOT_FAILED: 'templates.saveFolderFailed', CHOOSER_PENDING: 'templates.chooserPending', READER_STOPPED: 'templates.readerStopped' };
    return keys[code] ? t(keys[code]) : code.startsWith('templates.') ? t(code) : fallback ? t(fallback) : code;
  }
  var previews = new Map(), previewBytes = 0;
  function clearPreviews() { previews.clear(); previewBytes = 0; }
  function cachedPreview(path) {
    var url = previews.get(path);
    if (url) { previews.delete(path); previews.set(path, url); }
    return url;
  }
  function cachePreview(path, url) {
    previewBytes -= previews.get(path)?.length || 0;
    previews.delete(path); previews.set(path, url); previewBytes += url.length;
    while (previews.size > 48 || previewBytes > 8 * 1024 * 1024) {
      var oldest = previews.keys().next().value;
      previewBytes -= previews.get(oldest).length; previews.delete(oldest);
    }
  }

  function checkTemplate(path) {
    if (typeof path !== 'string' || path[0] !== '/' || path.includes('\0') || !/\.dotx$/i.test(path)) throw Error('templates.invalidTemplate');
  }
  async function editTemplate(path) {
    checkTemplate(path);
    return window.AscDesktopEditor.advancedTemplateEdit(config.token, path);
  }

  function openTemplate(path) {
    checkTemplate(path);
    // macOS ASCEventsController -> CreateLocalFile(..., templatePath).
    // This sets m_bIsSaved=false and leaves Save/Save As entirely to the editor.
    window.AscDesktopEditor.execCommand('create:new', JSON.stringify({ template: { path: path, id: -1 } }));
  }

  async function readCatalog(signal, directory) {
    if (signal.aborted) throw Error('templates.cancelled');
    var value = await window.AscDesktopEditor.advancedTemplateCatalog(config.token, directory);
    if (signal.aborted) throw Error('templates.cancelled');
    value = JSON.parse(value);
    if (value.error || typeof value.directory !== 'string' || !Array.isArray(value.folders) || !Array.isArray(value.templates)) throw Error(value.error || 'READ_FAILED');
    return value;
  }

  function element(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }
  function button(className, title, click) {
    var node = element('button', className);
    node.type = 'button';
    node.title = title;
    node.setAttribute('aria-label', title);
    node.addEventListener('click', click);
    return node;
  }
  function icon(path) {
    var node = element('span', 'my-templates-icon');
    node.setAttribute('aria-hidden', 'true');
    node.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';
    return node;
  }

  function page(onCleanup, language) {
    i18n = onlytypeTemplatesI18n(language);
    var root = element('div', 'templates-page my-templates');
    var header = element('div', 'my-templates-heading');
    var title = element('h2', 'templates-title', t('templates.title'));
    var refreshButton = button('my-templates-refresh', t('templates.refresh'), refresh);
    refreshButton.append(icon('M20 7v5h-5 M20 12a8 8 0 1 0-2 5 M20 7v5'));
    var chooseButton = button('my-templates-choose', t('templates.chooseFolder'), chooseFolder);
    chooseButton.append(icon('M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3Z'));
    header.append(title, chooseButton, refreshButton);
    var breadcrumbs = element('nav', 'my-templates-breadcrumbs');
    breadcrumbs.setAttribute('aria-label', t('templates.path'));
    var status = element('p', 'my-templates-status');
    status.setAttribute('role', 'status');
    var grid = element('div', 'my-templates-grid');
    var busy = element('div', 'my-templates-busy');
    busy.setAttribute('aria-hidden', 'true');
    root.append(header, breadcrumbs, status, grid, busy);
    var directory = '', name = '', controller, disposed = false;

    function refresh() { clearPreviews(); navigate(directory); }
    async function chooseFolder() {
      chooseButton.disabled = true;
      try {
        var value = JSON.parse(await window.AscDesktopEditor.advancedTemplateChooseFolder(config.token, { prompt: t('templates.choosePrompt'), message: t('templates.chooseMessage') }));
        if (disposed) return;
        if (value.error) throw Error(value.error);
        if (value.root) { clearPreviews(); navigate(''); }
      } catch (error) {
        if (!disposed) status.textContent = errorText(error);
      } finally { if (!disposed) chooseButton.disabled = false; }
    }
    function renderBreadcrumbs() {
      breadcrumbs.replaceChildren();
      breadcrumbs.hidden = !directory;
      if (!directory) return;
      var parts = directory ? directory.split('/') : [];
      [name].concat(parts).forEach(function(name, index) {
        var target = parts.slice(0, index).join('/');
        if (index) breadcrumbs.append(element('span', '', '/'));
        var segment = button('', name, function() { navigate(target); });
        segment.textContent = name;
        if (index === parts.length) {
          segment.setAttribute('aria-current', 'page');
          segment.disabled = true;
        }
        breadcrumbs.append(segment);
      });
    }
    // Opening a document takes a moment in the app; say so at once.
    var openingTimer;
    function opening() {
      busy.classList.add('active');
      clearTimeout(openingTimer);
      openingTimer = setTimeout(function() { busy.classList.remove('active'); }, 3000);
    }
    function card(item, folder) {
      var node = button('my-templates-card', item.name, function() {
        if (folder) navigate(item.directory);
        else { opening(); openTemplate(item.path); }
      });
      var frame = element('span', 'my-templates-frame' + (folder ? ' my-templates-folder' : ''));
      frame.append(icon(folder ? 'M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10H3Z' : 'M14 3H6v18h12V7Z M14 3v5h4 M9 12h6 M9 16h6'));
      node.append(frame, element('span', 'my-templates-name', item.name));
      if (folder) grid.append(node);
      else {
        var wrapper = element('div', 'my-templates-item');
        var edit = button('my-templates-edit', t('templates.edit', [item.name]), async function() {
          try { opening(); await editTemplate(item.path); }
          catch (error) { if (!disposed) status.textContent = errorText(error); }
        });
        edit.append(icon('M4 20h4L19 9l-4-4L4 16Z M13.5 6.5l4 4'));
        wrapper.append(node, edit);
        grid.append(wrapper);
      }
      return frame;
    }
    function loadPreviews(templates, frames, signal) {
      var items = new Map(frames.map(function(frame, index) { return [frame, templates[index]]; }));
      var visible = new Set(), queue = new Map(), images = new Map(), loading = false, loadingFrame;
      async function drain() {
        if (loading) return;
        loading = true;
        try {
          while (!signal.aborted && queue.size) {
            var entry = queue.entries().next().value, frame = entry[0], path = entry[1].path;
            queue.delete(frame);
            if (!visible.has(frame)) continue;
            loadingFrame = frame;
            var url = cachedPreview(path);
            if (!url) {
              try {
                var value = JSON.parse(await window.AscDesktopEditor.advancedTemplatePreview(config.token, path));
                url = !value.error && typeof value.url === 'string' && value.url.startsWith('data:image/jpeg;base64,') ? value.url : null;
              } catch (_) { url = null; }
              if (signal.aborted) return;
              if (url) cachePreview(path, url);
            }
            if (url && visible.has(frame)) {
              var image = element('img');
              image.alt = ''; image.src = url;
              image.addEventListener('error', function(event) { event.target.remove(); });
              images.set(frame, image); frame.append(image);
            }
            loadingFrame = null;
          }
        } finally { loading = false; loadingFrame = null; }
      }
      var observer = new IntersectionObserver(function(entries) {
        if (signal.aborted) return;
        entries.forEach(function(entry) {
          var frame = entry.target;
          if (entry.isIntersecting) {
            visible.add(frame);
            if (!images.has(frame) && frame !== loadingFrame) queue.set(frame, items.get(frame));
          } else {
            visible.delete(frame); queue.delete(frame);
            images.get(frame)?.remove(); images.delete(frame);
          }
        });
        void drain();
      }, { root: grid, rootMargin: '240px 0px' });
      signal.addEventListener('abort', function() { observer.disconnect(); queue.clear(); visible.clear(); images.clear(); }, { once: true });
      frames.forEach(function(frame) { observer.observe(frame); });
    }
    async function navigate(next) {
      if (controller) controller.abort();
      var current = controller = new AbortController();
      directory = next;
      renderBreadcrumbs();
      grid.replaceChildren();
      status.textContent = t('templates.loading');
      try {
        var catalog = await readCatalog(current.signal, directory);
        name = catalog.name;
        renderBreadcrumbs();
        catalog.folders.forEach(function(folder) { card(folder, true); });
        var frames = catalog.templates.map(function(template) { return card(template, false); });
        status.textContent = catalog.folders.length || catalog.templates.length ? '' : t('templates.empty');
        loadPreviews(catalog.templates, frames, current.signal);
      } catch (error) {
        if (!current.signal.aborted) status.textContent = errorText(error, 'templates.readFailed');
      }
    }
    onCleanup(function() {
      disposed = true;
      controller.abort();
      clearTimeout(openingTimer);
      chooseButton.removeEventListener('click', chooseFolder);
      refreshButton.removeEventListener('click', refresh);
    });
    navigate('');
    return root;
  }
  window.onlyofficeMyTemplates = { page: page, openTemplate: openTemplate, editTemplate: editTemplate, readCatalog: readCatalog };
})();
