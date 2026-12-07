// Executed only inside a disposable extension profile.
(async () => {
  const problems={};
  for (let i=0;i<3400;i++) {
    const companies={};
    for (let j=0;j<12;j++) companies["QA "+((i+j)%470)]={"30d":null,all:(i+j)%101};
    problems["fixture-"+i]=companies;
  }
  const snapshot={schemaVersion:1,source:{name:"Benchmark",url:"https://example.org/benchmark",
    origin:"Synthetic test fixture",updated:"2026-01-15",license:"Test data",frequencyUnit:"percent"},problems};
  const started=performance.now(),meta=await FreeCodeDatasetStore.replace(snapshot);
  const importedMs=performance.now()-started,latencies=[];
  for(let n=0;n<100;n++) {
    const begin=performance.now();
    const page=await FreeCodeDatasetStore.read("fixture-"+(n*31));
    latencies.push(performance.now()-begin);
    if (Object.keys(page.companies).length!==12) throw new Error("Incomplete indexed result");
  }
  const missing=await FreeCodeDatasetStore.read("unknown-problem");
  if (Object.keys(missing.companies).length!==0) throw new Error("Unknown problem returned matches");
  latencies.sort((a,b)=>a-b);
  await FreeCodeDatasetStore.clear();
  return {problems:meta.problems,associations:meta.associations,bytes:new TextEncoder().encode(JSON.stringify(snapshot)).length,
    importMs:Math.round(importedMs),reads:latencies.length,medianMs:latencies[49],p95Ms:latencies[94]};
})()
