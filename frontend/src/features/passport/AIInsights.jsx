import { useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, ChevronUp, FileDown, FileSearch, Eye, EyeOff, Sparkles } from 'lucide-react';
import { passportApi } from '../../api/passports.js';

export default function AIInsights({ batteryId, version, hidden = false, onGenerated }) {
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const outdated = result && result.facts.registry.version < version;

  async function generate() {
    setBusy(true);
    setError('');
    try { setResult(await passportApi.insights(batteryId)); onGenerated?.(); }
    catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }

  return <section id="ai-insights" className="panel ai-insights" aria-labelledby="ai-insights-title" hidden={hidden}>
    <header className="ai-header">
      <div className="ai-brand"><span className="ai-mark"><Sparkles size={21} /></span><div>
        <h2 id="ai-insights-title">AI Insights</h2>
        <p>Review service history and gaps in the passport.</p>
      </div></div>
      <div className="ai-header-actions">
        <button className="button ai-collapse" aria-expanded={!collapsed} aria-controls="ai-insights-content"
          onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? <><Eye size={16} /> Show insights <ChevronDown size={15} /></> : <><EyeOff size={16} /> Hide insights <ChevronUp size={15} /></>}
        </button>
        <button className="button ai-generate" onClick={() => void generate()} disabled={busy}>
          <Sparkles size={16} /> {busy ? 'Reviewing passport…' : result ? 'Refresh analysis' : 'Generate analysis'}
        </button>
      </div>
    </header>
    <div id="ai-insights-content" className="ai-content" hidden={collapsed}>
    {error && <p className="message error" role="alert">{error}</p>}
    {outdated && <p className="message warning" role="status">This analysis covers passport v{result.facts.registry.version}. Refresh analysis for v{version}.</p>}
    {!result ? <p className="ai-intro">Generate a source-linked review of the latest inspection, open defects, repairs, recorded measurements and missing documentation.</p> : <div className="ai-result">
      <div className="ai-summary"><span className="tag version">Passport v{result.facts.registry.version}</span>
        <p>{result.insight.summary}</p>
        <small>{result.mode === 'ai' ? 'AI written from verified passport facts' : 'Record based summary'} · Compellio checksum verified</small>
      </div>
      <LatestReading latest={result.facts.latestInspection} />
      <HealthTrend history={result.facts.sohHistory} />
      <div className="ai-columns">
        <InsightList title="Open issues" items={result.insight.openIssues} icon={AlertTriangle} empty="No open defects are recorded." />
        <InsightList title="Repairs recorded" items={result.insight.repairs} icon={CheckCircle2} empty="No repairs are recorded." />
        <InsightList title="Documentation to review" items={result.insight.missingData} icon={FileSearch} empty="No key gaps detected in these records." />
      </div>
      <section className="ai-change-panel">
        <div><h3>What changed</h3><p>{result.delta.available
          ? `Passport v${result.delta.previousVersion} → v${result.delta.currentVersion}`
          : `Passport v${result.delta.currentVersion} · first available version`}</p></div>
        {result.delta.available ? result.delta.changes.length
          ? <ul>{result.delta.changes.map((change, index) => <li key={`${change.id ?? index}-${index}`}><span>{change.id ?? 'Passport'}</span> {change.label}</li>)}</ul>
          : <p>No service or measurement changes since the previous recorded version.</p>
          : <p>Version comparison will appear after another verified passport version is recorded.</p>}
      </section>
      <section className="ai-next-steps"><h3>Suggested documentation steps</h3>
        <ul>{result.facts.nextSteps.map((step, index) => <li key={`${index}-${step.text}`}>
          <span>{step.text}</span>{step.sourceIds.length > 0 && <small>Related records: {step.sourceIds.join(', ')}</small>}
        </li>)}</ul>
      </section>
      <div className="ai-sources"><strong>Passport records</strong><p>{result.insight.sourceIds.length
        ? result.insight.sourceIds.join(' · ') : 'No service record IDs yet'}</p>
        <a href="#history">Open service history</a></div>
      <div className="ai-report-actions"><button className="button secondary" onClick={() => exportReport(result)}>
        <FileDown size={16} /> Export Battery Health Brief as PDF
      </button><small>Opens your browser’s print dialog. Choose “Save as PDF”.</small></div>
      {result.providerMessage && <p className="muted ai-note">{result.providerMessage}</p>}
      {result.generatedAt && <p className="muted ai-note">Generated {new Date(result.generatedAt).toLocaleString()}</p>}
    </div>}
    </div>
  </section>;
}

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/gu, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function exportReport(result) {
  const { facts, insight, delta } = result;
  const esc = escapeHtml;
  const list = (items, empty) => items.length
    ? `<ul>${items.map((item) => `<li>${esc(item)}</li>`).join('')}</ul>` : `<p>${esc(empty)}</p>`;
  const sourceRows = facts.sources.map((source) => `<li><strong>${esc(source.id)}</strong> · ${esc(source.type)}${source.date ? ` · ${esc(source.date)}` : ''}</li>`).join('');
  const latest = facts.latestInspection;
  const sohRows = facts.sohHistory.map((item) => `<tr><td>${esc(item.date)}</td><td>${esc(item.value)}%</td><td>${esc(item.id)}</td></tr>`).join('');
  const latestReading = latest ? `<section><h2>Latest recorded inspection</h2><p><strong>${esc(latest.id)}</strong> · ${esc(latest.result)} · ${esc(latest.date)}</p><p>${[
    latest.stateOfHealthPercent == null ? null : `SoH ${esc(latest.stateOfHealthPercent)}%`,
    latest.measuredPackVoltageV == null ? null : `Pack voltage ${esc(latest.measuredPackVoltageV)} V`,
    latest.cycleCount == null ? null : `${esc(latest.cycleCount)} cycles`,
  ].filter(Boolean).join(' · ') || 'No measurements were entered for this inspection.'}</p></section>` : '<section><h2>Latest recorded inspection</h2><p>No inspection has been recorded.</p></section>';
  const changes = delta.available ? delta.changes.length
    ? list(delta.changes.map((change) => `${change.id ? `${change.id}: ` : ''}${change.label}`), '')
    : '<p>No service or measurement changes since the previous recorded version.</p>'
    : '<p>This is the first earlier version available for comparison.</p>';
  const documentHtml = `<!doctype html><html><head><meta charset="utf-8"><title>CellTrace Battery Health Brief · ${esc(facts.battery.serialNumber)}</title>
    <style>@page{size:A4;margin:17mm}*{box-sizing:border-box}body{font:10pt/1.5 Arial,sans-serif;color:#1a3029;margin:0}header{padding-bottom:13px;border-bottom:3px solid #087557;margin-bottom:18px}.brand{font-size:10pt;color:#087557;font-weight:bold;letter-spacing:.12em;text-transform:uppercase}h1{font-size:25pt;line-height:1.1;margin:5px 0}h2{font-size:13pt;margin:17px 0 6px;color:#0b684d}p{margin:5px 0}.meta{color:#526760;font-size:9pt}.identity{display:grid;grid-template-columns:1fr 1fr;gap:6px 20px;padding:12px;background:#f1f7f3;border:1px solid #d9e6df;border-radius:6px}.identity span{display:block;color:#62736d;font-size:8pt}.summary{font-size:12pt;font-weight:bold;padding:12px 14px;background:#eff8f2;border-left:4px solid #27946a}ul{padding-left:19px;margin:5px 0}li{margin:4px 0}.proof{word-break:break-all;font:8pt/1.45 monospace;padding:9px;background:#f5f7f6;border:1px solid #e0e7e3;border-radius:5px}.pill{display:inline-block;padding:3px 7px;background:#e5f3eb;border-radius:4px;font-weight:bold;color:#19563f}table{width:100%;border-collapse:collapse;font-size:9pt}th,td{text-align:left;padding:5px 8px;border-bottom:1px solid #d9e6df}th{color:#526760}footer{border-top:1px solid #d9e6df;margin-top:20px;padding-top:8px;color:#526760;font-size:8pt}section{break-inside:avoid}</style></head><body>
    <header><div class="brand">CellTrace 3D · Verified product passport</div><h1>Battery Health Brief</h1><p class="meta">Prepared ${esc(new Date(result.generatedAt).toLocaleString())} · Record-based summary for service review</p></header>
    <div class="identity"><div><span>Battery</span><strong>${esc(facts.battery.manufacturer)} ${esc(facts.battery.model)}</strong></div><div><span>Serial number</span><strong>${esc(facts.battery.serialNumber)}</strong></div><div><span>CellTrace ID</span><strong>${esc(facts.battery.id)}</strong></div><div><span>Registry version</span><strong>v${esc(facts.registry.version)} · <span class="pill">Checksum verified</span></strong></div><div><span>Registry TAR ID</span><strong>${esc(facts.registry.tarId)}</strong></div><div><span>Summary mode</span><strong>${result.mode === 'ai' ? 'AI wording · record facts' : 'CellTrace record summary'}</strong></div></div>
    <section><h2>Passport summary</h2><p class="summary">${esc(insight.summary)}</p></section>
    ${latestReading}
    <section><h2>Recorded state-of-health history</h2>${sohRows ? `<table><thead><tr><th>Date</th><th>SoH</th><th>Inspection</th></tr></thead><tbody>${sohRows}</tbody></table>` : '<p>No SoH measurements have been recorded.</p>'}</section>
    <section><h2>Open issues</h2>${list(insight.openIssues, 'No open defects are recorded.')}</section>
    <section><h2>Repairs recorded</h2>${list(insight.repairs, 'No repairs are recorded.')}</section>
    <section><h2>Documentation to review</h2>${list(insight.missingData, 'No key documentation gaps were detected in the available records.')}</section>
    <section><h2>Suggested documentation steps</h2>${list(facts.nextSteps.map((step) => `${step.text}${step.sourceIds.length ? ` (records: ${step.sourceIds.join(', ')})` : ''}`), 'No suggested steps.')}</section>
    <section><h2>Changes from previous passport version</h2><p class="meta">${delta.available ? `v${esc(delta.previousVersion)} → v${esc(delta.currentVersion)}` : `v${esc(delta.currentVersion)} · first available version`}</p>${changes}</section>
    <section><h2>Registry proof</h2><p class="proof">SHA-256 checksum: ${esc(facts.registry.checksum)}<br>Verification: current TAR version and checksum confirmed by CellTrace against Compellio Registry.</p></section>
    <section><h2>Source records</h2>${sourceRows ? `<ul>${sourceRows}</ul>` : '<p>No service record IDs are available yet.</p>'}</section>
    <footer>This brief summarizes records stored in the digital product passport. It is not an independent battery test, safety certification, or a substitute for a qualified technician’s inspection. All measurements shown are only those entered in the source passport.</footer>
    </body></html>`;
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:800px;height:1100px;border:0;opacity:0;pointer-events:none';
  document.body.appendChild(frame);
  const printDocument = frame.contentDocument;
  printDocument.open(); printDocument.write(documentHtml); printDocument.close();
  frame.contentWindow.addEventListener('afterprint', () => frame.remove(), { once: true });
  window.setTimeout(() => frame.remove(), 60_000);
  window.setTimeout(() => { try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch { frame.remove(); } }, 120);
}

function LatestReading({ latest }) {
  return <section className="ai-reading">
    <div><strong>Latest recorded inspection</strong><span>{latest ? `${latest.id} · ${latest.date} · ${latest.result.replaceAll('-', ' ')}` : 'No inspection recorded'}</span></div>
    {latest && <dl>
      <div><dt>State of health</dt><dd>{latest.stateOfHealthPercent == null ? 'Not recorded' : `${latest.stateOfHealthPercent}%`}</dd></div>
      <div><dt>Pack voltage</dt><dd>{latest.measuredPackVoltageV == null ? 'Not recorded' : `${latest.measuredPackVoltageV} V`}</dd></div>
      <div><dt>Cycle count</dt><dd>{latest.cycleCount == null ? 'Not recorded' : latest.cycleCount}</dd></div>
    </dl>}
  </section>;
}

function HealthTrend({ history }) {
  if (history.length < 2) return <section className="ai-trend">
    <div><h3>Recorded SoH trend</h3><p>{history.length
      ? 'One measurement is recorded. Add another inspection measurement to compare over time.'
      : 'No SoH measurements are recorded yet. No values are estimated.'}</p></div>
    {history.length === 1 && <strong>{history[0].value}% · {history[0].date}</strong>}
  </section>;
  const width = 320; const height = 118; const left = 28; const right = 307; const top = 13; const bottom = 88;
  const points = history.map((item, index) => ({ ...item,
    x: left + (right - left) * index / (history.length - 1), y: bottom - (bottom - top) * item.value / 100 }));
  return <section className="ai-trend">
    <div><h3>Recorded SoH trend</h3><p>Measured values only · no interpolated or predicted points</p></div>
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`State of health measurements from ${history[0].date} to ${history.at(-1).date}`}>
      <line x1={left} y1={top} x2={left} y2={bottom} /><line x1={left} y1={bottom} x2={right} y2={bottom} />
      <text x="2" y={top + 4}>100%</text><text x="8" y={bottom + 3}>0%</text>
      <polyline points={points.map(({ x, y }) => `${x},${y}`).join(' ')} />
      {points.map((point) => <g key={point.id}><circle cx={point.x} cy={point.y} r="4" />
        <title>{`${point.id}: ${point.value}% on ${point.date}`}</title><text x={point.x} y={bottom + 17} textAnchor="middle">{point.value}%</text>
      </g>)}
    </svg>
    <ul>{history.map((item) => <li key={item.id}><strong>{item.value}%</strong> · {item.date} · {item.id}</li>)}</ul>
  </section>;
}

function InsightList({ title, items, icon: Icon, empty }) {
  return <section className="ai-list"><h3><Icon size={16} /> {title}</h3>
    {items.length ? <ul>{items.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}</ul> : <p>{empty}</p>}
  </section>;
}
