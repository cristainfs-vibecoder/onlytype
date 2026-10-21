/* Origem: SuperDoc/src/lib/focus-modality.js; cópia local para o ONLYOFFICE. */
/* Origem: Quill/src/lib/focus-modality.js; cópia local do SuperDoc. */
// Inputs also match :focus-visible after a click; track navigation explicitly.
const root = document.documentElement;
const controller = new AbortController();
const options = { capture: true, signal: controller.signal };
const navigationKeys = new Set(["Tab", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"]);

root.dataset.focusModality = "pointer";
document.addEventListener("pointerdown", () => {
  root.dataset.focusModality = "pointer";
}, options);
document.addEventListener("keydown", (event) => {
  if (!event.metaKey && !event.ctrlKey && !event.altKey && navigationKeys.has(event.key)) {
    root.dataset.focusModality = "keyboard";
  }
}, options);

if (import.meta.hot) import.meta.hot.dispose(() => controller.abort());
