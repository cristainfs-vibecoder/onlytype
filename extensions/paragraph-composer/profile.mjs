import {createHash} from 'node:crypto';

export function verifySources(manifest, {engine, patch}) {
  if (manifest?.version !== '10.0.0-169') throw Error('Unknown composer engine version');
  for (const [name, bytes] of [['engine.js', engine], ['sdkjs.patch', patch]]) {
    const actual = createHash('sha256').update(bytes).digest('hex');
    if (manifest.sourceHashes?.['../paragraph-composer/' + name] !== actual)
      throw Error('Composer source differs from installed build: ' + name);
  }
}
