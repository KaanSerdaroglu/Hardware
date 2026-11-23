import type { ProofCase } from './cases';

/** Standalone local engineering report. No imports, external fonts, network or app route. */
export function renderReport(cases: ProofCase[]): string {
  const payload = JSON.stringify(cases).replace(/</g, '\\u003c');
  const failures = cases.flatMap((c) => c.checks.filter((k) => !k.passed)).length;
  return `<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Circuit feasibility · Hardware Explorer</title>
<style>
:root{color-scheme:light dark;--paper:#e9ece6;--panel:#f6f7f4;--ink:#17201d;--muted:#56605b;--line:#cdd3cc;--gold:#7a5600}
*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font:16px/1.5 system-ui,sans-serif}main{max-width:1160px;margin:auto;padding:32px 20px}h1{font-size:30px;margin:0}h2{font-size:23px;margin-top:0}h3{font-size:18px}p{max-width:80ch}header{border-bottom:1px solid var(--line);padding-bottom:20px}small,.muted{color:var(--muted)}.layout{display:grid;grid-template-columns:260px minmax(0,1fr);gap:32px;margin-top:24px}nav{display:flex;flex-direction:column;gap:4px;max-height:70vh;overflow:auto;position:sticky;top:16px;align-self:start}button{font:inherit;color:inherit;background:transparent;border:1px solid transparent;border-radius:4px;text-align:left;padding:9px;cursor:pointer}button:hover{background:var(--panel)}button[aria-pressed=true]{border-color:var(--gold);background:var(--panel)}button:focus-visible{outline:3px solid var(--gold)}section{min-width:0}table{border-collapse:collapse;width:100%;font-size:14px}th,td{padding:9px;text-align:left;border-bottom:1px solid var(--line);overflow-wrap:anywhere}th{font-weight:600}.scroll{overflow:auto}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px}.issue{padding:12px 16px;border-left:4px solid #a44929;background:var(--panel);margin:12px 0}.issue p{margin:5px 0}.status{display:inline-block;background:var(--panel);border:1px solid var(--line);padding:5px 10px;margin-top:12px}.wave{width:100%;height:auto;background:var(--panel);border:1px solid var(--line)}.measurements{display:grid;grid-template-columns:1fr 1fr;gap:16px}a{color:var(--gold)}.scope{border-left:3px solid var(--gold);padding-left:16px}details{margin-top:18px}footer{border-top:1px solid var(--line);margin-top:32px;padding-top:16px;font-size:14px}@media(max-width:700px){.layout{grid-template-columns:1fr}nav{max-height:200px;overflow:auto;border-bottom:1px solid var(--line)}.measurements{grid-template-columns:1fr}}@media(prefers-color-scheme:dark){:root{--paper:#17201d;--panel:#222d27;--ink:#e9ece6;--muted:#adb9b1;--line:#46554b;--gold:#e5be62}}
</style>
<main><header><small>Hardware Explorer · Phase 1 engineering report</small><h1>Circuit feasibility</h1>
<p class="scope">This is a validation harness, not the circuit editor. Component parameters are explicit synthetic test models, not calibrated manufacturer parts. Select working and broken cases to inspect the calculated results and correction hints.</p>
<div class="status" id="suite-status">${cases.length} cases · ${failures === 0 ? 'All checks passed' : `${failures} checks failed`}</div>
<p class="muted">Generated from actual solver and UART runs. Selecting a case shows that recorded run; it does not edit or rerun a circuit. Run <code>npm run check:circuit</code> to regenerate.</p></header>
<div class="layout"><nav aria-label="Proof cases" id="cases"></nav><section id="detail" aria-live="polite"></section></div>
<footer>Limits: 32 nodes, 64 devices, 80 numerical iterations. DC / quasi-static PWL models only; no capacitance, thermal damage or full transistor physics. UART proof: generated 8N1 frames, five standard rates, instruction-boundary MCU service. No complete firmware-visible UART error model.
<p>Model equations and numerical tolerances: <code>docs/circuit-phase1.md</code>. Source evidence: <code>docs/circuit-phase1-sources.md</code>. UART source: <a href="https://github.com/wokwi/avr8js">avr8js 0.21.1</a>; board sources: <a href="https://docs.arduino.cc/hardware/uno-rev3/">Arduino Uno</a>. These links open only if you choose them.</p></footer></main>
<script>
const cases=${payload};
const escape=(value)=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const table=(rows)=>'<div class="scroll"><table>'+rows.map((row,i)=>'<tr>'+row.map(x=>'<'+(i?'td':'th')+'>'+escape(typeof x==='number'?Number(x.toPrecision(7)):x)+'</'+(i?'td':'th')+'>').join('')+'</tr>').join('')+'</table></div>';
function wave(c){
 if(!c.edges?.length)return '';
 const first=c.edges[0].cycle,last=Math.max(c.edges.at(-1).cycle,...(c.samples||[]).map(s=>s.cycle))+1000;
 const x=t=>35+(t-first)/(last-first)*650,y=v=>v===null?75:v?30:120;
 let path='M'+x(first)+' '+y(c.edges[0].level);
 for(let i=1;i<c.edges.length;i++){path+=' H'+x(c.edges[i].cycle)+' V'+y(c.edges[i].level);}
 path+=' H685';
 return '<h3>Generated line and receiver samples</h3><svg class="wave" viewBox="0 0 720 160" role="img" aria-label="UART line waveform with receiver sample points"><text x="5" y="35" fill="currentColor">1</text><text x="5" y="125" fill="currentColor">0</text><path d="'+path+'" stroke="currentColor" fill="none" stroke-width="2"/>'+(c.samples||[]).map(s=>'<circle cx="'+x(s.cycle)+'" cy="'+y(s.level)+'" r="4" fill="#c08a12"/><text x="'+x(s.cycle)+'" y="150" text-anchor="middle" font-size="10" fill="currentColor">'+escape(s.bit)+'</text>').join('')+'</svg>'+table([['Sample','Cycle','Level'],...(c.samples||[]).map(s=>[s.bit,s.cycle,s.level===null?'unknown':Number(s.level)])]);
}
function show(id){
 const c=cases.find(c=>c.id===id)||cases[0];
 document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===c.id)));
 let html='<h2>'+escape(c.title)+'</h2><p>'+escape(c.description)+'</p><h3>Verification</h3>'+table([['Check','Observed','Expected','Result'],...c.checks.map(k=>[k.label,k.observed,k.expected,k.passed?'Pass':'FAIL'])]);
 html+='<h3>Detected conditions and hints</h3>';
 html+=c.diagnostics.length?c.diagnostics.map(d=>'<div class="issue"><strong>'+escape(d.severity+': '+d.code)+'</strong><p>'+escape(d.observation)+'</p><p><b>Hint:</b> '+escape(d.hint)+'</p><small>Affected: '+escape(d.affected.join(', ')||'circuit')+'</small></div>').join(''):'<p>No detected issues in this case.</p>';
 if('volts' in c)html+='<h3>Measurements</h3>'+(c.volts===null?'<p>Unknown — this solve produced no valid measurements.</p>':'<div class="measurements">'+table([['Node','Volts'],...Object.entries(c.volts||{})])+table([['Branch','Amps'],...Object.entries(c.amps||{})])+'</div>');
 html+=wave(c);
 if(c.circuit)html+='<details><summary>Test circuit and explicit parameters</summary><pre>'+escape(JSON.stringify(c.circuit,null,2))+'</pre></details>';
 document.getElementById('detail').innerHTML=html;
}
for(const c of cases){const b=document.createElement('button');b.type='button';b.dataset.id=c.id;b.textContent=c.title;b.addEventListener('click',()=>show(c.id));document.getElementById('cases').append(b);}
show(cases[0].id);
</script></html>`;
}
