import test from 'node:test';
import assert from 'node:assert/strict';
import { changeSelectedTextCase, textCaseOptions } from '../extensions/style-editor/ui/src/text-case-command.js';
test('case transformations dispatch only the SDK enum, leaving selection and history to its command',()=>{
  const calls=[];
  const host={Asc:{c_oAscChangeTextCaseType:Object.fromEntries(textCaseOptions.map((option,index)=>[option.value,index]))},editor:{asc_ChangeTextCase:type=>calls.push(type)}};
  for(const option of textCaseOptions)changeSelectedTextCase(host,option.value);
  assert.deepEqual(calls,[0,1,2,3,4]);
  assert.throws(()=>changeSelectedTextCase(host,'unknown'));
  assert.throws(()=>changeSelectedTextCase({},'UpperCase'));
  assert.equal(calls.length,5);
});
