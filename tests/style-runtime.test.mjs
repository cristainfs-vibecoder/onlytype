import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
test('native style invalidation does not add a second pass over adjacent paragraphs', async () => {
  const source = await readFile(new URL('validation/upstream/sdkjs/word/Editor/Styles.js', root), 'utf8');
  const body = source.match(/RecalculateRelatedParagraphs\s*:\s*function\(\)\s*\{([\s\S]*?)\n\t\},/)[1];
  for (const marked of [false, true]) {
    let native = 0, extra = 0;
    class Paragraph { Refresh_RecalcData() { native++; } Refresh_RecalcData2() { extra++; } Get_DocumentNext() { return this.next; } }
    const paragraphs = Array.from({ length: 1000 }, () => new Paragraph());
    paragraphs.forEach((p, i) => { p.Parent = paragraphs; p.next = paragraphs[i + 1]; });
    const styles = { Default: { Paragraph: 'normal' } };
    const recalculate = vm.runInNewContext(`(function(){${body}})`, {
      AscCommon: { History: { GetAllParagraphsForRecalcData: () => paragraphs } },
      AscDFH: { historyitem_Paragraph_PStyle: 1 }, AscWord: { Paragraph },
      private_GetWordLogicDocument: () => ({ Get_Styles: () => styles, Add_ChangedStyle() {} }),
    });
    recalculate.call({ Id: 'normal', NoIndentAfter: marked });
    assert.equal(native, 1000);
    assert.equal(extra, 0, `rule=${marked}: redundant adjacent invalidations`);
  }
});
