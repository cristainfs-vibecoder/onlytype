export class DocumentWorkspace {
  documents = new Map();
  active = null;
  visible = [];

  add(id, document) {
    const added = !this.documents.has(id);
    if (added) this.documents.set(id, document);
    this.select(id);
    return added;
  }

  select(id) {
    if (!this.documents.has(id)) return;
    if (this.visible.length < 2) this.visible = [id];
    else if (!this.visible.includes(id)) this.visible[this.visible.indexOf(this.active)] = id;
    this.active = id;
  }

  splitWith(id) {
    if (!this.active || id === this.active || !this.documents.has(id)) return;
    this.visible = [this.active, id];
    this.active = id;
  }

  unsplit() {
    if (this.active) this.visible = [this.active];
  }

  remove(id) {
    this.documents.delete(id);
    this.visible = this.visible.filter(document => document !== id);
    if (this.active !== id) return;
    this.active = this.visible[0] ?? this.documents.keys().next().value ?? null;
    if (this.active && !this.visible.length) this.visible = [this.active];
  }
}

export function downloadFormats(fileType) {
  if (fileType === 'docx' || fileType === 'dotx') return ['pdf', 'docx'];
  if (fileType === 'xlsx' || fileType === 'pptx') return ['pdf', fileType];
  return fileType === 'pdf' ? ['pdf'] : [];
}
