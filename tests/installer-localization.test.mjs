import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { componentPackage, distribution } from '../packaging/macos/desktop/distribution.mjs';

test('Installer resources provide English and Brazilian Portuguese welcome and conclusion screens',async()=>{
 for(const language of ['en','pt-BR'])for(const page of ['welcome','conclusion']){
  const html=await readFile(new URL(`../packaging/macos/desktop/resources/${language}.lproj/${page}.html`,import.meta.url),'utf8');
  assert.ok(html.includes(`<html lang="${language}">`));
  assert.match(html,/<meta charset="utf-8">/);
  assert.match(html,/color-scheme: light dark/);
  assert.match(html,/<h1>.+<\/h1>/);
  assert.doesNotMatch(html,/https?:\/\//);
 }
});

test('Distribution selects localized screens and the component package without customization or JavaScript',()=>{
 const xml=distribution('1.2.3');
 assert.match(xml,/<title>OnlyType<\/title>/);
 assert.match(xml,/<welcome file="welcome.html" mime-type="text\/html"\/>/);
 assert.match(xml,/<conclusion file="conclusion.html" mime-type="text\/html"\/>/);
 assert.match(xml,/<options customize="never" require-scripts="false" hostArchitectures="arm64"\/>/);
 assert.match(xml,/<os-version min="13.5"\/>/);
 assert.match(xml,/<line choice="onlytype"\/>/);
 assert.match(xml,/<choice id="onlytype"[^>]+><pkg-ref id="local.onlyoffice.retail.layer"\/><\/choice>/);
 assert.ok(xml.includes(`version="1.2.3" onConclusion="none">${componentPackage}</pkg-ref>`));
});

test('package build wraps the component with productbuild and localized resources',async()=>{
 const build=await readFile(new URL('../packaging/macos/desktop/build.mjs',import.meta.url),'utf8');
 assert.match(build,/pkgbuild[^\n]+join\(work,componentPackage\)/);
 assert.match(build,/writeFile\(distributionFile,distribution\(version\)\)/);
 assert.match(build,/productbuild[^\n]+'--distribution',distributionFile,'--resources',join\(repo,'packaging\/macos\/desktop\/resources'\),'--package-path',work,pkg/);
 const postinstall=await readFile(new URL('../packaging/macos/desktop/scripts/postinstall',import.meta.url),'utf8');
 assert.match(postinstall,/installer\.mjs" apply/);
});

test('welcome describes the default only for users without an update choice', async () => {
 const en = await readFile(new URL('../packaging/macos/desktop/resources/en.lproj/welcome.html', import.meta.url), 'utf8');
 const pt = await readFile(new URL('../packaging/macos/desktop/resources/pt-BR.lproj/welcome.html', import.meta.url), 'utf8');
 assert.ok(en.includes('If you have not chosen how ONLYOFFICE updates yet, automatic updates are turned off.'));
 assert.ok(pt.includes('Se você ainda não escolheu como o ONLYOFFICE se atualiza, a atualização automática é desligada.'));
});
