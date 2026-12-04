import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {evaluateContinuation,loadContinuation,gitBlobSha} from "./research-continuation.mjs";
const root=fileURLToPath(new URL("../..",import.meta.url));
const snapshot=loadContinuation(root);
test("original source blob is pinned exactly (no silent DB changes)",()=>{
 const bytes=readFileSync(new URL("../../tw/data/dir.json",import.meta.url));
 assert.equal(gitBlobSha(bytes),snapshot.ledger.source.blob_sha);
 assert.equal(gitBlobSha(bytes),snapshot.sourceSha);
});
test("finished IDs excluded; research queue is a historical snapshot, not a completion counter",()=>{
 const s=evaluateContinuation(snapshot);
 assert.equal(s.checkpoint.total,3513);
 assert.equal(s.checkpoint.processed,snapshot.ledger.progress.nonpartner_processed);
 assert.equal(s.checkpoint.remaining,snapshot.ledger.progress.nonpartner_remaining);
 assert.equal(s.next_batch.length,30);
 assert.equal(new Set(s.next_batch.map(x=>x.clinic_id)).size,30);
 assert.equal(s.auto_continue_allowed,false);
 assert.equal(s.status,"BLOCKED_NO_VERIFIER");
 const completed=new Set(snapshot.batches.flatMap(b=>b.records.map(r=>r.clinic_id)));
 assert.ok(s.next_batch.every(x=>!completed.has(x.clinic_id)));
});
test("connected verifier permits continuing only while actual work remains",()=>{
 const s=evaluateContinuation({...snapshot,hasVerifier:true});
 assert.equal(s.status,"READY");
 assert.equal(s.auto_continue_allowed,true);
});
test("incorrect cursor or duplicate ID never moves the checkpoint",()=>{
 const bad=structuredClone(snapshot);
 bad.ledger.progress.nonpartner_processed+=1;
 assert.throws(()=>evaluateContinuation(bad),/RESEARCH_INTEGRITY_STOP/);
 const dup=structuredClone(snapshot);
 dup.batches[1].records[0].clinic_id=dup.batches[0].records[0].clinic_id;
 assert.throws(()=>evaluateContinuation(dup),/RESEARCH_INTEGRITY_STOP/);
});
test("source SHA, queue ID mapping or partner mutation stops safely",()=>{
 const wrong=structuredClone(snapshot);
 wrong.sourceSha="0000000000000000000000000000000000000000";
 assert.throws(()=>evaluateContinuation(wrong),/SHA/);
 const tamper=structuredClone(snapshot);
 tamper.queue.targets[0].row_index=0;
 assert.throws(()=>evaluateContinuation(tamper),/대기열 원본 행/);
});
