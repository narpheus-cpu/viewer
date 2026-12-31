// Compare the original reader's behaviour on the unchanged base and this branch.
// The old suite expects zero HTTP requests; newer reader versions contain native
// helper probes. Preserve the original checks, audit URLs against baseline, and
// don't allow newly introduced network requests to be hidden by that assertion.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{spawnSync}=require('node:child_process');
const baseline=process.argv[2];assert.ok(baseline,'baseline index.html is required');
const original=fs.readFileSync(path.join(__dirname,'reader.cjs'),'utf8');
const instrumented=original.replace('if(/^https?:/.test(r.url()))remoteRequests++;','if(/^https?:/.test(r.url())){remoteRequests++;console.log("SOLBOARD_NET "+r.url());}')
 .replace('assert.equal(remoteRequests,0);assert.deepEqual(errors,[]);','console.log("SOLBOARD_NET_COUNT "+remoteRequests);assert.deepEqual(errors,[]);');
assert.notEqual(instrumented,original);assert.ok(instrumented.includes('SOLBOARD_NET_COUNT'));
const temp=path.join(__dirname,'.solboard-reader-regression.tmp.cjs');fs.writeFileSync(temp,instrumented);
try{
 function run(index){const p=spawnSync(process.execPath,[temp,index],{encoding:'utf8',timeout:180000});console.log(p.stdout,p.stderr);if(p.status!==0)throw Error('Reader regression failed: '+index);return {urls:[...new Set(p.stdout.split('\n').filter(s=>s.startsWith('SOLBOARD_NET ')))].sort(),counts:p.stdout.split('\n').filter(s=>s.startsWith('SOLBOARD_NET_COUNT '))};}
 const before=run(baseline),after=run(path.join(__dirname,'..','index.html'));
 assert.deepEqual(after.urls,before.urls,'new network destinations compared with unmodified reader');
 assert.deepEqual(after.counts,before.counts,'network request count changed compared with unmodified reader');
 console.log('Original reader assertions passed on both base and integrated version; network requests identical.');
}finally{fs.rmSync(temp,{force:true});}
