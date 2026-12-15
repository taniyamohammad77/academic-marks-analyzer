import { useEffect, useMemo, useRef, useState } from 'react';
import { createWorker } from 'tesseract.js';
import { parseEvents, parseMarks } from './plannerParsing.js';

const SCHEDULE_KEY = 'academic-ledger-timetable-v1';

function readSchedule() {
  try {
    const value = JSON.parse(localStorage.getItem(SCHEDULE_KEY) || '[]');
    return Array.isArray(value) ? value.filter(item => item && typeof item.id === 'string' && typeof item.title === 'string' && typeof item.date === 'string') : [];
  } catch {
    return [];
  }
}

function todayString() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function daysUntil(date) {
  const [year, month, day] = date.split('-').map(Number);
  const target = new Date(year, month - 1, day);
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - startToday) / 86400000);
}

function formatDate(date) {
  return new Date(`${date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });
}

export default function Planner({ onImportMarks }) {
  const [events, setEvents] = useState(readSchedule);
  const [scanText, setScanText] = useState('');
  const [scanType, setScanType] = useState('timetable');
  const [scanBusy, setScanBusy] = useState(false);
  const [scanError, setScanError] = useState('');
  const [photoUrl, setPhotoUrl] = useState('');
  const [eventTitle, setEventTitle] = useState('');
  const [eventDate, setEventDate] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [remindDaily, setRemindDaily] = useState(true);
  const [notice, setNotice] = useState('');
  const [clock, setClock] = useState(Date.now());
  const inAppSeen = useRef(new Set());
  const notificationSeen = useRef(new Set());
  const today = todayString();

  const upcoming = useMemo(() => events.filter(event => event.date >= today).sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`)), [events, today, clock]);
  const timetablePreview = useMemo(() => scanType === 'timetable' ? parseEvents(scanText) : [], [scanText, scanType]);

  useEffect(() => {
    try { localStorage.setItem(SCHEDULE_KEY, JSON.stringify(events)); }
    catch { setNotice('Could not save timetable in this browser.'); }
  }, [events]);

  useEffect(() => {
    const interval = window.setInterval(() => setClock(Date.now()), 30000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    const checkReminders = async () => {
      const now = new Date();
      const currentDay = todayString();
      const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const due = events.filter(event => event.remindDaily && event.date >= currentDay && (!event.time || currentTime >= event.time));
      let storageUnavailable = false;
      const hasSeen = (event, prefix, seen) => {
        const key = `${prefix}${event.id}`;
        if (seen.current.has(`${key}:${currentDay}`)) return true;
        try {
          if (localStorage.getItem(key) === currentDay) {
            seen.current.add(`${key}:${currentDay}`);
            return true;
          }
        } catch { storageUnavailable = true; }
        return false;
      };
      const markSeen = (event, prefix, seen) => {
        const key = `${prefix}${event.id}`;
        seen.current.add(`${key}:${currentDay}`);
        try { localStorage.setItem(key, currentDay); }
        catch { storageUnavailable = true; }
      };
      const inAppReady = due.filter(event => !hasSeen(event, 'academic-ledger-in-app-', inAppSeen));
      if (inAppReady.length) {
        inAppReady.forEach(event => markSeen(event, 'academic-ledger-in-app-', inAppSeen));
        setNotice(inAppReady.length === 1 ? `Reminder: ${inAppReady[0].title} is ${daysUntil(inAppReady[0].date) === 0 ? 'today' : `in ${daysUntil(inAppReady[0].date)} days`}.` : `${inAppReady.length} timetable reminders are due.`);
      }
      const notificationReady = due.filter(event => !hasSeen(event, 'academic-ledger-notified-', notificationSeen));
      if (notificationReady.length && 'serviceWorker' in navigator && 'Notification' in window && Notification.permission === 'granted') {
        try {
          const registration = await navigator.serviceWorker.ready;
          await registration.showNotification('Academic Ledger reminder', { body: notificationReady.map(event => `${event.title} · ${formatDate(event.date)}`).join('\n'), tag: `ledger-${currentDay}` });
          notificationReady.forEach(event => markSeen(event, 'academic-ledger-notified-', notificationSeen));
        } catch { setNotice('Could not show a system alert. Check this site’s notification permission.'); }
      }
      if (storageUnavailable) setNotice('Browser storage is unavailable. Reminders will be remembered only while this app stays open.');
    };
    checkReminders();
    const interval = window.setInterval(checkReminders, 30000);
    return () => window.clearInterval(interval);
  }, [events]);

  useEffect(() => () => { if (photoUrl) URL.revokeObjectURL(photoUrl); }, [photoUrl]);

  async function scanPhoto(file) {
    if (!file) return;
    if (!file.type.startsWith('image/')) { setScanError('Choose an image file or take a photo.'); return; }
    setScanError('');
    setScanText('');
    setPhotoUrl(URL.createObjectURL(file));
    setScanBusy(true);
    let worker;
    try {
      worker = await createWorker('eng');
      const result = await worker.recognize(file);
      setScanText(result.data.text.trim());
      if (!result.data.text.trim()) setScanError('No text found. Try a clearer, well-lit photo.');
    } catch {
      setScanError('Could not read this photo. Try again with a clearer image.');
    } finally {
      await worker?.terminate();
      setScanBusy(false);
    }
  }

  function saveEvent(event) {
    event.preventDefault();
    if (!eventTitle.trim() || !eventDate) return;
    setEvents(current => [...current, { id: crypto.randomUUID(), title: eventTitle.trim(), date: eventDate, time: eventTime, remindDaily }]);
    setEventTitle(''); setEventDate(''); setEventTime(''); setRemindDaily(true); setNotice('Timetable reminder saved.');
  }

  function addScannedEvents() {
    const parsed = parseEvents(scanText);
    if (!parsed.length) { setScanError('No dated timetable lines found. Put each subject on its own line with a date (DD/MM, DD/MM/YYYY, YYYY-MM-DD, or a weekday), or enter an event below.'); return; }
    setEvents(current => [...current, ...parsed]);
    setScanText(''); setNotice(`${parsed.length} timetable item${parsed.length === 1 ? '' : 's'} added. Check the dates below.`);
  }

  function importScannedResults() {
    const parsed = parseMarks(scanText);
    if (parsed?.error === 'mixed-maxima') { setScanError('The scanned rows use different maximum marks. Import one shared maximum at a time, or enter the assessment manually.'); return; }
    if (!parsed) { setScanError('Could not find rows like “Math 42 / 50”. You can still copy the marks into an assessment manually.'); return; }
    onImportMarks(parsed.rows, parsed.maximum);
    setNotice('Scanned marks copied into a new assessment. Review them before saving.');
  }

  async function enableNotifications() {
    if (!('Notification' in window)) { setNotice('System alerts are not supported here. In-app reminders will still appear.'); return; }
    if (!window.isSecureContext) { setNotice('System alerts need a secure (HTTPS) site. In-app reminders still work here.'); return; }
    let permission;
    try { permission = await Notification.requestPermission(); }
    catch { setNotice('This preview cannot request notification permission. Open the app directly in a secure browser tab and enable alerts there.'); return; }
    if (permission !== 'granted' || Notification.permission !== 'granted') {
      setNotice('Your browser is blocking notifications for this site. Allow notifications in the site settings, then click Enable alerts again.');
      return;
    }
    if ('serviceWorker' in navigator) {
      try {
        await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}reminder-sw.js`);
        const registration = await navigator.serviceWorker.ready;
        await registration.showNotification('Academic Ledger alerts are on', { body: 'You’ll get a reminder when a timetable item is due while this app is open.', tag: 'ledger-alerts-test' });
        setNotice('Test alert sent. Daily timetable alerts are enabled while this app is open.');
        return;
      } catch {
        try {
          new Notification('Academic Ledger alerts are on', { body: 'You’ll get a reminder when a timetable item is due while this app is open.' });
          setNotice('Test alert sent. Daily timetable alerts are enabled while this app is open.');
          return;
        } catch {
          setNotice('The browser allowed permission but could not display the alert. Check browser and device notification settings.');
          return;
        }
      }
    }
    try {
      new Notification('Academic Ledger alerts are on', { body: 'You’ll get a reminder when a timetable item is due while this app is open.' });
      setNotice('Test alert sent. Daily timetable alerts are enabled while this app is open.');
    } catch { setNotice('Could not show a system alert. In-app reminders are still available.'); }
  }

  async function shareScan() {
    if (!scanText) return;
    if (navigator.share) {
      try { await navigator.share({ title: 'Academic Ledger scan', text: scanText }); } catch { /* User cancelled sharing. */ }
    } else {
      await navigator.clipboard?.writeText(scanText);
      setNotice('Scanned text copied so you can share it.');
    }
  }

  return <section className="panel planner-panel" aria-label="Timetable and photo scan">
    <div className="panel-heading"><div><p className="eyebrow">PLAN AHEAD</p><h2>Timetable &amp; photo scan</h2><p className="panel-subtitle">Photograph a timetable or marks sheet. Text recognition runs in this browser; check the results before using them.</p></div></div>
    <div className="planner-grid">
      <div className="scan-card">
        <div className="planner-card-heading"><div><span className="planner-icon" aria-hidden="true">▧</span><div><h3>Scan a timetable or marks</h3><p>Take a photo or choose an image.</p></div></div></div>
        <label className="scan-upload"><input type="file" accept="image/*" capture="environment" onChange={event => scanPhoto(event.target.files?.[0])} /><span>Take photo or choose image</span></label>
        {photoUrl && <img className="scan-preview" src={photoUrl} alt="Photo selected for text scanning" />}
        {scanBusy && <p className="scan-status" role="status">Reading photo… The first scan may take a little longer while the text model loads.</p>}
        {scanError && <p className="form-error" role="alert">{scanError}</p>}
        {scanText && <>
          <label className="field scan-type"><span>What did you scan?</span><select value={scanType} onChange={event => setScanType(event.target.value)}><option value="timetable">Timetable</option><option value="marks">Marks sheet</option></select></label>
          {scanType === 'timetable' && <div className="scan-timetable-preview" aria-live="polite">
            <h4>Recognized subjects and dates</h4>
            {timetablePreview.length ? <div className="scan-preview-list">{timetablePreview.map(item => <div className="scan-preview-row" key={item.id}><strong>{item.title}</strong><span>{formatDate(item.date)}{item.time ? ` · ${item.time}` : ''}</span></div>)}</div> : <p>No dated subject rows recognized yet. Edit the text into one row per item, including a date or weekday, for example: <b>Physics · 16/12/2026 · 09:00</b>.</p>}
          </div>}
          <label className="field"><span>Recognized text — edit mistakes before using</span><textarea rows="6" value={scanText} onChange={event => setScanText(event.target.value)} /></label>
          <div className="scan-actions"><button className="primary-button" onClick={scanType === 'marks' ? importScannedResults : addScannedEvents}>{scanType === 'marks' ? 'Use marks in assessment' : 'Add dated timetable items'}</button><button className="secondary-button" onClick={shareScan}>Share text</button></div>
        </>}
      </div>
      <div className="schedule-card">
        <div className="planner-card-heading"><div><span className="planner-icon" aria-hidden="true">◷</span><div><h3>Upcoming timetable</h3><p>Events disappear from this list after their date.</p></div></div><button className="secondary-button notification-button" onClick={enableNotifications}>Enable alerts</button></div>
        {notice && <p className="planner-notice" role="status">{notice}</p>}
        {upcoming.length ? <div className="schedule-list">{upcoming.map(event => {
          const remaining = daysUntil(event.date);
          return <article className={`schedule-item ${remaining === 0 ? 'is-today' : ''}`} key={event.id}><div className="schedule-date"><strong>{new Date(`${event.date}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</strong><span>{remaining === 0 ? 'Today' : remaining === 1 ? 'Tomorrow' : `In ${remaining} days`}</span></div><div className="schedule-info"><h4>{event.title}</h4><p>{formatDate(event.date)}{event.time ? ` · ${event.time}` : ''}</p></div><button className="schedule-delete" aria-label={`Remove ${event.title}`} onClick={() => setEvents(current => current.filter(item => item.id !== event.id))}>×</button></article>;
        })}</div> : <div className="schedule-empty">No upcoming dates yet. Add one below or scan a timetable photo.</div>}
        <form className="schedule-form" onSubmit={saveEvent}>
          <h4>Add a reminder</h4>
          <label className="field"><span>Event or subject</span><input value={eventTitle} onChange={event => setEventTitle(event.target.value)} placeholder="e.g. Physics exam" required /></label>
          <div className="schedule-fields"><label className="field"><span>Date</span><input type="date" min={today} value={eventDate} onChange={event => setEventDate(event.target.value)} required /></label><label className="field"><span>Time (optional)</span><input type="time" value={eventTime} onChange={event => setEventTime(event.target.value)} /></label></div>
          <label className="remind-check"><input type="checkbox" checked={remindDaily} onChange={event => setRemindDaily(event.target.checked)} /><span>Remind me daily until this date</span></label>
          <button className="primary-button">Save reminder</button>
        </form>
      </div>
    </div>
    <p className="reminder-limit">Reminders update each day and stop appearing after the event date. Browser alerts are sent while the app is open; open it again to see any current reminders.</p>
  </section>;
}
