import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildResearchIndex,prioritizeFollowups} from "./research-ops.mjs";
import {generateQueue} from "./research-queue.mjs";
const load=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),"utf8"));
const ledger=load("./research-ledger-v1.json");
const batches=ledger.batches.map(x=>load("./research-batches/"+x.batch_id+".json"));
test("research progress is read from 3513 nonpartner clinic source and distinct verified IDs",()=>{
 const v=buildResearchIndex(ledger,batches);
 assert.equal(v.stats.nonpartner_total,3513);
 assert.equal(v.stats.recorded_unique,ledger.progress.nonpartner_processed);
 assert.equal(v.stats.official_sites,ledger.progress.official_homepage_verified);
 assert.equal(v.stats.remaining_reported,ledger.progress.nonpartner_remaining);
 assert.equal(v.stats.consistency_ok,true);
 assert.equal(v.stats.batch_count,ledger.batches.length);
 assert.equal(v.issues.length,0);
 assert.equal(v.stats.progress_pct,Math.round(ledger.progress.nonpartner_processed/ledger.source.nonpartner_rows*10000)/100);
});
test("missing one batch is a fatal error, not silently a smaller progress report",()=>{
 assert.throws(()=>buildResearchIndex(ledger,batches.slice(0,1)),/누락/);
});
test("duplicate hospital IDs are not double counted and flag audit error",()=>{
 const b=structuredClone(batches);
 b[1].records[0].clinic_id=b[0].records[0].clinic_id;
 const v=buildResearchIndex(ledger,b);
 assert.equal(v.stats.recorded_unique,ledger.progress.nonpartner_processed-1);
 assert.equal(v.stats.consistency_ok,false);
 assert.equal(v.issues.length,1);
});
test("unverified sites only get retry after date threshold, and verified fields can be enriched",()=>{
 const v=buildResearchIndex(ledger,batches);
 const noDue=prioritizeFollowups(v,{today:"2026-12-02"});
 assert.equal(noDue.retry.length,0);
 assert.equal(noDue.refresh.length,0);
 assert.ok(noDue.enrich.length>0);
 assert.ok(noDue.manual_review.length>0);
 const due=prioritizeFollowups(v,{today:"2027-01-02",limit:5000});
 assert.ok(due.retry.length>0);
 assert.equal(due.refresh.length,v.stats.official_sites);
 assert.ok(due.enrich.length>0);
 assert.ok(due.retry.every(r=>r.website_verified===false));
});
test("queue generator stays read-only and starts first pass at latest recorded cursor",async()=>{
 const q=await generateQueue({today:"2026-12-02"});
 assert.equal(q.next_first_pass_row_index,70);
 assert.equal(q.nonpartner_total,3513);
 assert.equal(q.summary.recorded_unique,ledger.progress.nonpartner_processed);
 assert.equal(q.followups.retry.length,0);
 assert.equal(q.followups.refresh.length,0);
 assert.equal(q.schema_version,"skinbridge.research-queue.v1");
});
