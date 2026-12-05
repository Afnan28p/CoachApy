// Berkas kalender .ics: pengingat jadwal tanpa server, lewat aplikasi kalender tiap pemain.
import type { TeamEvent } from './workspace';
import { EVENT_TYPES } from './workspace';

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** RFC 5545: baris maksimal 75 oktet, lanjutan diawali spasi. */
export function foldLine(line: string): string {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = '';
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = '';
      size = 0;
    }
    cur += ch;
    size += n;
  }
  out.push(cur);
  return out.join('\r\n ');
}

const compact = (date: string) => date.replace(/-/g, '');
const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');

function addMinutes(date: string, time: string, minutes: number) {
  const [y, m, d] = date.split('-').map(Number);
  const [h, n] = time.split(':').map(Number);
  const t = new Date(y, m - 1, d, h, n + minutes);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${t.getFullYear()}${p(t.getMonth() + 1)}${p(t.getDate())}T${p(t.getHours())}${p(t.getMinutes())}00`;
}

function nextDay(date: string) {
  const [y, m, d] = date.split('-').map(Number);
  const t = new Date(y, m - 1, d + 1);
  const p = (x: number) => String(x).padStart(2, '0');
  return `${t.getFullYear()}${p(t.getMonth() + 1)}${p(t.getDate())}`;
}

/** Waktu ditulis tanpa zona ("floating"): mengikuti jam lokal perangkat pemain. */
export function buildIcs(teamName: string, events: TeamEvent[], now = new Date()): string {
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Coach Apy//Jadwal Tim//ID', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(teamName)}`];
  for (const e of events) {
    const label = EVENT_TYPES.find((t) => t.id === e.type)?.label ?? e.type;
    lines.push('BEGIN:VEVENT', `UID:${e.id}@coach-apy`, `DTSTAMP:${stamp(now)}`);
    if (e.time) {
      lines.push(`DTSTART:${addMinutes(e.date, e.time, 0)}`, `DTEND:${addMinutes(e.date, e.time, e.durationMin)}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${compact(e.date)}`, `DTEND;VALUE=DATE:${nextDay(e.date)}`);
    }
    lines.push(`SUMMARY:${esc(`${label}: ${e.title}`)}`);
    if (e.notes) lines.push(`DESCRIPTION:${esc(e.notes)}`);
    lines.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${esc(e.title)}`, 'TRIGGER:-PT1H', 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join('\r\n') + '\r\n';
}
