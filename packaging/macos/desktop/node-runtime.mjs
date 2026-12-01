import { stat, mkdir, cp, rm, mkdtemp } from 'node:fs/promises';
import { join, dirname } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { sha256 } from '../../../scripts/release-manifest.mjs';
const run = promisify(execFile);
export function nodeScript(source, pin) {
  return source.replaceAll('@NODE_SHA256@', pin.sha256).replaceAll('@NODE_VERSION@', pin.version)
    .replaceAll('@NODE_PLATFORM@', pin.platform).replaceAll('@NODE_ARCH@', pin.arch);
}
export async function bundleNode(build, destination, pin) {
  const cache = join(build, 'cache'), name = `node-v${pin.version}-${pin.platform}-${pin.arch}`;
  await mkdir(cache, { recursive: true });
  let source = process.env.ONLYOFFICE_NODE_SOURCE, stage;
  try {
    if (!source) {
      const tarball = join(cache, name + '.tar.gz');
      try { await stat(tarball); }
      catch (error) {
        if (error.code !== 'ENOENT') throw error;
        await run('/usr/bin/curl', ['--fail', '--location', '--proto', '=https', '--tlsv1.2', `https://nodejs.org/dist/v${pin.version}/${name}.tar.gz`, '--output', tarball], { timeout: 120000, maxBuffer: 65536 });
      }
      if (await sha256(tarball) !== pin.tarballSha256) throw Error('Official Node tarball SHA-256 mismatch');
      stage = await mkdtemp(join(cache, '.node-'));
      await run('/usr/bin/tar', ['-xzf', tarball, '-C', stage, name + '/bin/node', name + '/LICENSE']);
      source = join(stage, name, 'bin/node');
    }
    if (await sha256(source) !== pin.sha256) throw Error('Bundled Node SHA-256 mismatch');
    await run('/usr/bin/codesign', ['--verify', '--strict', '-R', '=anchor apple generic and certificate leaf[subject.OU] = "' + pin.team + '"', source]);
    const { stdout } = await run(source, ['-p', 'JSON.stringify([process.versions.node,process.platform,process.arch])']);
    if (stdout.trim() !== JSON.stringify([pin.version, pin.platform, pin.arch])) throw Error('Node version/platform mismatch');
    await mkdir(destination, { recursive: true });
    await cp(source, join(destination, 'node'));
    await cp(join(dirname(source), '../LICENSE'), join(destination, 'LICENSE'));
  } finally { if (stage) await rm(stage, { recursive: true, force: true }); }
}
