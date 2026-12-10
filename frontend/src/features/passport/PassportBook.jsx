import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, BatteryCharging, BookOpen, Download, ExternalLink, ShieldCheck, X } from 'lucide-react';
import { isLocalPassportUrl, passportBookData, publicPassportUrl } from './passport-book-data.js';

const lastPage = 4;
const desktopQuery = '(min-width: 900px)';

export default function PassportBook({ passport, verification, busy, error, disabled, onVerify, onClose, openerRef, initialPage = 0 }) {
  const dialog = useRef(null);
  const stage = useRef(null);
  const turning = useRef(false);
  const [page, setPage] = useState(initialPage);
  const [spread, setSpread] = useState(() => window.matchMedia(desktopQuery).matches);
  const [turn, setTurn] = useState(null);
  const [qr, setQr] = useState('');
  const [qrError, setQrError] = useState('');
  const [message, setMessage] = useState('');
  const [copyFallback, setCopyFallback] = useState('');
  const [downloading, setDownloading] = useState(false);
  const book = passportBookData(passport, verification);
  const { battery } = book;
  const left = spread && page > 0 ? page - (page + 1) % 2 : page;
  const right = spread && left > 0 ? left + 1 : left;
  const verificationText = [book.registryStatus, book.anchorStatus, ...book.proofFields.map(([label, value]) => `${label}: ${value}`)].join('\n');

  useEffect(() => {
    const element = dialog.current;
    const opener = openerRef.current;
    const media = window.matchMedia(desktopQuery);
    const resize = () => { turning.current = false; setSpread(media.matches); setTurn(null); };
    media.addEventListener('change', resize);
    element.showModal();
    return () => { media.removeEventListener('change', resize); element.close(); opener?.focus(); };
  }, [openerRef]);

  const [sharedUrl, setSharedUrl] = useState(null);
  useEffect(() => {
    let active = true;
    async function makeLabel() {
      try {
        const url = publicPassportUrl(passport.batteryId);
        if (active) setSharedUrl(url);
        const { default: QRCode } = await import('qrcode');
        const image = await QRCode.toDataURL(url.href, { width: 320, margin: 4, errorCorrectionLevel: 'M' });
        if (active) setQr(image);
      } catch {
        if (active) setQrError('The QR label could not be generated. Check the configured public passport URL.');
      }
    }
    void makeLabel();
    return () => { active = false; };
  }, [passport.batteryId]);

  useEffect(() => {
    if (!turn) return;
    const timeout = window.setTimeout(finishTurn, 650);
    return () => window.clearTimeout(timeout);
  }, [turn]);

  function finishTurn() {
    turning.current = false;
    setTurn(null);
  }

  function go(target) {
    if (target < 0 || target > lastPage || turning.current) return;
    const nextLeft = spread && target > 0 ? target - (target + 1) % 2 : target;
    if (nextLeft === left) return;
    if (stage.current?.contains(document.activeElement)) stage.current.focus({ preventScroll: true });
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const forward = nextLeft > left;
      turning.current = true;
      setTurn({ forward, front: forward ? right : left, back: spread ? (forward ? nextLeft : nextLeft ? nextLeft + 1 : 0) : nextLeft,
        underLeft: left || null, underRight: right });
    }
    setPage(target);
  }

  function onKeyDown(event) {
    if (event.target.matches('textarea, input, select')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      go(event.key === 'ArrowLeft' ? left - 1 : right + 1);
    }
  }

  async function download(label = false) {
    setDownloading(true);
    setMessage('');
    try {
      const pdf = await import('./passport-book-pdf.js');
      const url = sharedUrl ?? publicPassportUrl(passport.batteryId, window.location.pathname);
      const args = [book, qr, url.href, isLocalPassportUrl(url)];
      if (label) pdf.downloadPassportLabel(...args);
      else pdf.downloadPassportPdf(...args);
    } catch {
      setMessage('Unable to download the PDF. Please try again.');
    } finally {
      setDownloading(false);
    }
  }

  async function copyProof() {
    setCopyFallback('');
    try {
      await navigator.clipboard.writeText(verificationText);
      setMessage('Verification details copied.');
    } catch {
      setCopyFallback(verificationText);
      setMessage('Select and copy the verification details below.');
    }
  }

  function renderPage(index, preview = false) {
    if (index === 0) return <section className="book-cover">
      <span className="book-imprint">CellTrace 3D</span>
      <BatteryCharging size={62} aria-hidden="true" />
      <div><h3>Battery Passport</h3><p>{battery.model}</p></div>
      <strong>{battery.serialNumber ?? battery.id}</strong>
      {battery.simulated && <span className="book-cover-tag">Simulated battery</span>}
    </section>;
    if (index === 1) return <>
      <h3>Battery identity</h3><Fields values={book.identity} />
      <h4>Rated specifications</h4><Fields values={book.specifications} />
    </>;
    if (index === 2) return <>
      <h3>Service history</h3>
      {book.inspection.length ? <Fields values={book.inspection} /> : <p>No inspection recorded.</p>}
      {book.history.length > 0 && <><h4>Recent public events</h4>
        <ul className="book-events">{book.history.slice(0, 3).map((entry) => <li key={entry.id}>
          <strong>{entry.title}</strong><span>{[entry.date, entry.location, entry.status].filter(Boolean).join(' · ')}</span>
        </li>)}</ul>
        {!preview && <a className="text-action book-history-link" href="#reader-service-history" onClick={onClose}>Full service history <ExternalLink size={14} /></a>}
      </>}
    </>;
    if (index === 3) return <>
      <h3>Compellio proof</h3>
      <p className="book-proof-path">CellTrace → Compellio → Blockchain</p>
      <div className="book-proof-status" data-matched={book.anchorMatched}>
        <span>{book.registryStatus}</span><strong>{book.anchorStatus}</strong>
      </div>
      <Fields values={book.proofFields} />
      {!preview && <div className="book-page-actions">
        <button className="button primary sm" type="button" disabled={disabled || Boolean(busy)} onClick={onVerify}>
          <ShieldCheck size={15} /> {busy === 'verify' ? 'Verifying…' : 'Verify passport'}</button>
        <button className="button secondary sm" type="button" onClick={() => void copyProof()}>Copy verification details</button>
      </div>}
      {!preview && error && <p role="alert" className="book-error">{error}</p>}
      {!preview && copyFallback && <textarea aria-label="Verification details" readOnly value={copyFallback} rows={3} onFocus={(event) => event.target.select()} />}
    </>;
    return <>
      <h3>Battery label</h3>
      {qr ? <div className="book-label">
        <img src={qr} alt="QR code for the public passport of this battery" width="136" height="136" />
        <strong>{battery.serialNumber ?? battery.id}</strong>
        {!preview && <a className="text-action" href={sharedUrl.href} target="_blank" rel="noreferrer">Open public link <ExternalLink size={13} /></a>}
        {isLocalPassportUrl(sharedUrl) && <p className="muted">Local demo link. Scan from the host machine or configure a reachable public URL.</p>}
      </div> : <p>{qrError || 'Preparing QR label…'}</p>}
      <p>Compare the serial on the battery with the serial in the passport. The QR opens the latest version for this unit.</p>
      {!preview && <button className="button secondary sm" type="button" disabled={!qr || downloading}
        onClick={() => void download(true)}>Download QR label</button>}
    </>;
  }

  function sheet(index, preview = false) {
    if (index === null) return <div className="book-blank" aria-hidden="true" />;
    return <div className={`book-sheet${index === 0 ? ' book-sheet-cover' : ''}`}>
      {renderPage(index, preview)}
      {index > 0 && <span className="book-folio" aria-label={`Page ${index} of ${lastPage}`}>{index} / {lastPage}</span>}
    </div>;
  }

  // Each desktop turn starts on one side of the spine and ends on the other.
  const baseLeft = spread ? (turn?.forward ? turn.underLeft : left || null) : left;
  const baseRight = spread && turn && !turn.forward ? turn.underRight : right;

  return <dialog ref={dialog} className="passport-book-dialog" aria-labelledby="passport-book-title"
    onCancel={(event) => { event.preventDefault(); onClose(); }} onKeyDown={onKeyDown}>
    <header className="passport-book-header">
      <h2 id="passport-book-title"><BookOpen size={19} aria-hidden="true" /> Battery passport</h2>
      <div>
        <button className="button secondary sm" type="button" disabled={downloading || busy === 'verify' || (!qr && !qrError)}
          onClick={() => void download()}><Download size={15} /> {downloading ? 'Preparing PDF…' : 'Download passport PDF'}</button>
        <button className="button ghost sm" type="button" autoFocus aria-label="Close passport" onClick={onClose}><X size={19} /></button>
      </div>
    </header>
    <div className="passport-book-body">
      <div ref={stage} tabIndex={-1} className={`passport-book-stage${spread ? ' book-spread' : ''}`}>
        <div className="book-base" inert={Boolean(turn)} aria-hidden={turn ? true : undefined}>
          {sheet(baseLeft, Boolean(turn))}
          {spread && sheet(baseRight, Boolean(turn))}
        </div>
        {turn && <div className={`book-turn ${turn.forward ? 'book-turn-forward' : 'book-turn-back'}`}
          inert aria-hidden="true" onAnimationEnd={(event) => { if (event.target === event.currentTarget) finishTurn(); }}>
          <div className="book-turn-front">{sheet(turn.front, true)}</div>
          <div className="book-turn-backface">{sheet(turn.back, true)}</div>
        </div>}
      </div>
      <nav className="passport-book-footer" aria-label="Passport pages">
        <button className="button secondary sm" type="button" aria-disabled={left === 0 || Boolean(turn)}
          onClick={() => go(left - 1)} aria-label="Previous page"><ArrowLeft size={19} /></button>
        <button className="button secondary sm" type="button" aria-disabled={right === lastPage || Boolean(turn)}
          onClick={() => go(right + 1)} aria-label="Next page"><ArrowRight size={19} /></button>
      </nav>
    </div>
    {message && <p className="passport-book-message" role="status">{message}</p>}
  </dialog>;
}

function Fields({ values }) {
  return <dl className="book-fields">{values.map(([label, value]) => <div key={label}>
    <dt>{label}</dt><dd>{value}</dd>
  </div>)}</dl>;
}
