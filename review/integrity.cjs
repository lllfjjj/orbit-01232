// Verify an unpacked directory or a checkout. No network access or writes.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..');
const read=p=>fs.readFileSync(path.join(root,p));
const hashes=new Map();
const entries=new Set(['SHA256SUMS']);
for(const row of read('SHA256SUMS').toString().trimEnd().split(/\r?\n/)){
  const m=/^([\da-f]{64})  ([A-Za-z0-9._/-]+)$/.exec(row);
  assert(m,'Malformed manifest entry');
  const [,expected,p]=m;
  assert(!path.isAbsolute(p)&&!p.split('/').includes('..')&&!entries.has(p));
  entries.add(p);
  const actual=createHash('sha256').update(read(p)).digest('hex');
  assert.equal(actual,expected,p);
  hashes.set(p,actual);
}
const inventory=read('source-index.csv').toString().trim().split(/\r?\n/);
assert.equal(inventory.shift(),'path,source,license,sha256');
const records=new Set();
for(const line of inventory){
  const [p,src,license,sha]=line.split(',');
  assert(src&&license==='LICENSE.md'&&entries.has(p)&&!records.has(p),p);
  assert.equal(sha,p==='SHA256SUMS'?'SELF':p==='source-index.csv'?'SEE-MANIFEST':hashes.get(p),p);
  records.add(p);
}
assert.deepEqual(records,entries);
console.log('PASS SHA-256:',hashes.size,'files. Source and license rows:',records.size,'including SHA256SUMS.');
