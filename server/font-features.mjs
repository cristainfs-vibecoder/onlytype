import { native, failure } from './files.mjs';

export class FontFeatureCatalog {
  constructor({ read = native } = {}) {
    this.read = read;
    this.revision = null;
    this.faces = new Map();
  }
  async get(parameters, revision = '') {
    const family = parameters.get('family');
    const bold = parameters.get('bold') || '0';
    const italic = parameters.get('italic') || '0';
    if (typeof family !== 'string' || !family.trim() || family.length > 128 || family.includes('\0') ||
        !['0', '1'].includes(bold) || !['0', '1'].includes(italic) ||
        ['family', 'bold', 'italic'].some(key => parameters.getAll(key).length > 1)) {
      throw failure('FONT_FEATURES', 'Informe uma família de fonte e suas variantes válidas.');
    }
    if (revision !== this.revision) {
      this.faces.clear();
      this.revision = revision;
    }
    const key = JSON.stringify([family.trim(), bold, italic]);
    if (!this.faces.has(key)) {
      const pending = this.read('font-features', family.trim(), bold, italic);
      this.faces.set(key, pending);
      pending.catch(() => { if (this.faces.get(key) === pending) this.faces.delete(key); });
    }
    return this.faces.get(key);
  }
}
