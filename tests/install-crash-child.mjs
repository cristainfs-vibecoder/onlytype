import{fixtureOptions}from'./install-fixture.mjs';import{installEngine}from'../extensions/contextual-indent/install-core.mjs';
const f=fixtureOptions(process.argv[2],{crashAfter:Number(process.argv[3])});await installEngine({...f.options,mode:'enable'});
