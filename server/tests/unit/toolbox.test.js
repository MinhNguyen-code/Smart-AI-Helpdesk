import test from 'node:test';
import assert from 'node:assert/strict';
import {webcrypto} from 'node:crypto';
import {analyzeLog,convertTimestamp,FILE_LIMIT,formatJson,ipv4Number,passwordAssessment,sha256File,subnetInfo,supportReport,testRegex,textDiff,TEXT_LIMIT} from '../../../src/features/toolbox/toolboxLogic.js';

test('IPv4 CIDR arithmetic handles /0, high unsigned addresses, /31 and /32',()=>{
 assert.equal(subnetInfo('255.255.255.255/0').totalAddresses,4294967296);
 assert.equal(subnetInfo('255.255.255.255/0').lastHost,'255.255.255.254');
 const subnet=subnetInfo('192.168.10.129/25');
 assert.equal(subnet.cidr,'192.168.10.128/25');assert.equal(subnet.netmask,'255.255.255.128');assert.equal(subnet.lastHost,'192.168.10.254');assert.equal(subnet.usableHosts,126);
 const pair=subnetInfo('10.0.0.3/31');assert.equal(pair.firstHost,'10.0.0.2');assert.equal(pair.lastHost,'10.0.0.3');assert.equal(pair.usableHosts,2);
 const host=subnetInfo('255.255.255.255/32');assert.equal(host.firstHost,'255.255.255.255');assert.equal(host.usableHosts,1);
});
test('IPv4 rejects ambiguous octal, overflow, hostnames, excess input and invalid prefixes',()=>{
 for(const value of ['127.0.0.01','256.0.0.1','-1.0.0.1','1.2.3','localhost','1.2.3.4.5','1e2.1.1.1'])assert.throws(()=>ipv4Number(value));
 for(const value of ['1.2.3.4','1.2.3.4/33','1.2.3.4/-1','1.2.3.4/024','1.2.3.4/24/1'])assert.throws(()=>subnetInfo(value));
});
test('SHA-256 matches a known vector and rejects oversized input before reading',async()=>{
 assert.equal((await sha256File(new File(['abc'],'sample.txt'),webcrypto)).sha256,'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
 await assert.rejects(()=>sha256File({size:FILE_LIMIT+1,arrayBuffer(){throw new Error('Must not read');}},webcrypto),/32 MiB/);
 await assert.rejects(()=>sha256File(new File([],'empty'),{}),/secure context/);
});
test('password assessment returns metadata without the password and warns about weak patterns',()=>{
 const secret='MyUnique-LongPhrase!678';assert.equal(passwordAssessment('1234567890123456').level,'Yếu');
 assert.ok(!JSON.stringify(passwordAssessment(secret)).includes(secret));assert.equal(passwordAssessment(secret).length,secret.length);
 assert.throws(()=>passwordAssessment('a'.repeat(1025)));
});
test('JSON formatting rejects invalid/oversized text and treats script-like values as inert data',()=>{
 globalThis.toolboxExecuted=false;
 assert.ok(formatJson('{"value":"<script>toolboxExecuted=true</script>","__proto__":{"polluted":true}}').text.includes('<script>'));
 assert.equal(globalThis.toolboxExecuted,false);assert.equal({}.polluted,undefined);
 assert.throws(()=>formatJson('{x:1}'));assert.throws(()=>formatJson(' '.repeat(TEXT_LIMIT+1)));
 delete globalThis.toolboxExecuted;
});
test('log analysis reports categories/candidates without raw secrets or claiming root cause',()=>{
 const result=analyzeLog('ERROR HTTP 503 token=supersecret\nWARN retry\nINFO ready\nother');
 assert.deepEqual(result.counts,{error:1,warning:1,info:1,other:1});assert.deepEqual(result.codes,[['503',1]]);
 assert.ok(!JSON.stringify(result).includes('supersecret'));assert.throws(()=>analyzeLog('\n'.repeat(5001)));
});
test('regex handles zero-length Unicode matches, invalid expressions and output limits',()=>{
 assert.deepEqual(testRegex('(?:)','gu','😀').matches.map(row=>row.index),[0,2]);
 assert.equal(testRegex('x','g','x'.repeat(250)).matches.length,200);
 assert.throws(()=>testRegex('(','g','x'));assert.throws(()=>testRegex('x','gg','x'));assert.throws(()=>testRegex('x','g','x'.repeat(65537)));
});
test('line diff preserves order and repeated lines, rejects unbounded work',()=>{
 const data=textDiff('a\nb\na','a\nc\na');assert.equal(data.added,1);assert.equal(data.removed,1);
 assert.equal(textDiff('','hello').removed,0);assert.equal(textDiff('hello','').added,0);
 assert.deepEqual(textDiff('a\na','a\na').rows.map(row=>row.type),['=','=']);
 assert.throws(()=>textDiff('\n'.repeat(501),''));
});
test('timestamps require explicit timezone and reject nonexistent dates',()=>{
 assert.equal(convertTimestamp('0').utc,'1970-01-01T00:00:00.000Z');
 assert.equal(convertTimestamp('1000','milliseconds').unixSeconds,1);
 assert.equal(convertTimestamp('2026-12-03T10:00:00+07:00').utc,'2026-12-03T03:00:00.000Z');
 for(const value of ['2026-12-03 10:00:00','2026-02-30T10:00:00Z','99999999999999999999','2026-12-03T25:00:00Z'])assert.throws(()=>convertTimestamp(value));
});
test('support report includes selected results only, with source, time and user notes',()=>{
 const report=supportReport([{title:'private',detail:'DO_NOT_SEND',selected:false},{title:'HTTP',detail:'200',at:'2026-12-03T00:00:00Z',source:'measured',selected:true}],'chưa xác minh');
 assert.ok(!report.includes('DO_NOT_SEND'));assert.match(report,/Nguồn: measured/);assert.match(report,/chưa xác minh/);
});
