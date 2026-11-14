import { writeFile, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const execute = promisify(execFile);

export function pdf(width = 200) {
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /Resources << >> /MediaBox [0 0 ${width} 200] >>`,
  ];
  let content = '%PDF-1.4\n';
  const entries = ['0000000000 65535 f '];
  for (const [index, object] of objects.entries()) {
    entries.push(String(content.length).padStart(10, '0') + ' 00000 n ');
    content += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  return Buffer.from(content + `xref\n0 4\n${entries.join('\n')}\ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${content.length}\n%%EOF\n`);
}

export async function docx(root, name, text) {
  const source = await mkdtemp(join(tmpdir(), 'onlyoffice-docx-'));
  try {
    await mkdir(join(source, 'word'));
    await mkdir(join(source, '_rels'));
    await writeFile(join(source, '[Content_Types].xml'), '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    await writeFile(join(source, '_rels/.rels'), '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    await writeFile(join(source, 'word/document.xml'), `<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>${text}</w:t></w:r></w:p><w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>`);
    const target = join(root, name);
    await execute('/usr/bin/zip', ['-q', '-r', target, '[Content_Types].xml', '_rels', 'word'], { cwd: source });
    return target;
  } finally { await rm(source, { recursive: true, force: true }); }
}
