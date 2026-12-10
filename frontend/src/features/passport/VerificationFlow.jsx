import { useEffect, useState } from 'react';
import { ArrowRight, Database, FileJson, Link2, Play } from 'lucide-react';

export const anchorOutcomes = {
  matched: 'Registry and blockchain checksums match.',
  mismatch: 'Registry and blockchain checksums differ.',
  'wrong-chain': 'The blockchain network does not match the TAR.',
  unavailable: 'Blockchain check unavailable.',
  'not-configured': 'Blockchain check is not configured.',
};

export default function VerificationFlow({ proof, busy, failed }) {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(() => !window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  useEffect(() => {
    if (!proof || !playing) return;
    const next = setTimeout(() => setActive(1), 500);
    const end = setTimeout(() => { setActive(2); setPlaying(false); }, 1050);
    return () => { clearTimeout(next); clearTimeout(end); };
  }, [proof, playing]);

  const pending = busy ? 'Checking…' : failed ? 'Check incomplete' : 'Awaiting verification';
  const anchor = proof?.anchor?.status;
  const stages = [
    { name: 'CellTrace', Icon: FileJson, status: 'Version selected', tone: 'selected',
      description: 'CellTrace requests the selected version using the battery’s permanent Registry identifier.' },
    { name: 'Compellio Registry', Icon: Database, status: proof?.verified ? 'Payload matches' : pending,
      tone: proof?.verified ? 'pass' : failed ? 'fail' : 'pending',
      description: 'CellTrace computes SHA-256 from the payload returned by Compellio and compares it with the stored checksum.' },
    { name: 'Blockchain', Icon: Link2, status: anchor === 'matched' ? 'Anchor matches' : anchor === 'mismatch' ? 'Mismatch'
      : anchor || proof ? 'Unavailable' : pending,
      tone: anchor === 'matched' ? 'pass' : anchor === 'mismatch' || failed ? 'fail' : 'pending',
      description: 'CellTrace reads the checksum anchored in the TAR contract for this version and compares it with the payload checksum.' },
  ];

  return <div className="registry-flow registry-flow-body" aria-busy={busy}>
    <ol className="registry-flow-path" aria-label="Verification workflow">
      {stages.map(({ name, Icon, status, tone }, index) => <li key={name}>
        <button type="button" aria-pressed={active === index} aria-controls="registry-flow-detail" data-tone={tone}
          onClick={() => { setPlaying(false); setActive(index); }}>
          <span className="registry-flow-node"><Icon size={19} aria-hidden="true" /><strong>{name}</strong></span>
          <span className="registry-flow-status">{status}</span>
        </button>
        {index < stages.length - 1 && <ArrowRight className="registry-flow-arrow" size={18} aria-hidden="true" />}
      </li>)}
    </ol>
    <div className="registry-stage-note">
      <p id="registry-flow-detail">{stages[active].description}</p>
      {proof && !window.matchMedia('(prefers-reduced-motion: reduce)').matches && <button type="button" className="button ghost sm"
        onClick={() => { if (playing) setPlaying(false); else { setActive(0); setPlaying(true); } }}>
        <Play size={13} aria-hidden="true" /> {playing ? 'Pause' : 'Replay'}
      </button>}
    </div>
  </div>;
}
