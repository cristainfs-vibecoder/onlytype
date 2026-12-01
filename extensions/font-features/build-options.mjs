import { resolve } from 'node:path';

export function buildOptions(args, root) {
  const options = { sdk: resolve(root, 'validation/sources/sdkjs'), output: resolve(root, 'validation/engine-built'), desktop: false };
  const explicit = args.includes('--source') || args.includes('--output');
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--desktop') options.desktop = true;
    else if (arg === '--source' || arg === '--output') {
      if (!args[i + 1] || args[i + 1].startsWith('--')) throw Error('Missing value for ' + arg);
      options[arg === '--source' ? 'sdk' : 'output'] = resolve(args[++i]);
    } else throw Error('Unknown build option: ' + arg);
  }
  if (options.desktop && !explicit) throw Error('Desktop builds require explicit --source and --output');
  if (explicit && (!args.includes('--source') || !args.includes('--output'))) throw Error('Use --source and --output together');
  if (explicit && options.output === resolve(root, 'validation/engine-built')) throw Error('Isolated build cannot overwrite the server SDK');
  return options;
}
