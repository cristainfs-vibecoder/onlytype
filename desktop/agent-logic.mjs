import { sameSecret } from '../server/security.mjs';
import { failure } from '../server/files.mjs';

export function authorizePlugin(headers, port, secret, preflight=false) {
  if(headers.host!==`127.0.0.1:${port}`||headers.origin!=='file://')throw failure('FORBIDDEN','Invalid desktop origin or host.',403);
  if(!preflight&&!sameSecret(headers.authorization?.replace(/^Bearer\s+/i,''),secret))throw failure('UNAUTHORIZED','Invalid desktop credential.',401);
}
export function savedEvidence({before,after,requestedAt,path,state}) {
  return Boolean(before&&after&&state?.path===path&&state.modified===false&&
    BigInt(after.mtimeNs)>BigInt(requestedAt)*1000000n&&
    (before.mtimeNs!==after.mtimeNs||before.size!==after.size||before.hash!==after.hash));
}
export function selectPath(editors,path) {
  const candidates=editors.filter(editor=>editor.path===path);
  if(!candidates.length)throw failure('EDITOR_OFFLINE','The exact file is not connected.',409);
  if(candidates.length!==1)throw failure('AMBIGUOUS_EDITOR','Multiple editors have this file open.',409);
  return candidates[0];
}
