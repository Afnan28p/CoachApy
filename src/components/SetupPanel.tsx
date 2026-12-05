import { AlertTriangle } from 'lucide-react';
import type { Lane, Manifest, ProFile, ProRegion, ProSeason, Side, StatSource, Tier } from '../types';
import { LANES, LANE_LABEL, TIERS } from '../types';
import { TEMPLATES, getTemplate } from '../lib/draft';

export interface Settings {
  templateId: string;
  tier: Tier;
  days: number;
  side: Side;
  lane: Lane | 'all';
  mode: 'live' | 'practice';
  limitPool: boolean;
  statSource: StatSource;
  proRegion: ProRegion;
  proSeason: ProSeason;
}

interface Props {
  settings: Settings;
  manifest: Manifest;
  poolSize: number;
  proFile: ProFile | null;
  proError: string | null;
  banNote: string | null;
  onChange: (patch: Partial<Settings>) => void;
  onManagePool: () => void;
}

export function SetupPanel({ settings, manifest, poolSize, proFile, proError, banNote, onChange, onManagePool }: Props) {
  const tiers = TIERS.filter((t) => manifest.snapshots.some((s) => s.rank === t.id));
  const days = [...new Set(manifest.snapshots.filter((s) => s.rank === settings.tier).map((s) => s.days))].sort(
    (a, b) => a - b,
  );
  const tpl = getTemplate(settings.templateId);
  const pro = settings.statSource === 'pro';
  const seasons = [
    ...new Set(
      (proFile?.entries ?? []).filter((e) => settings.proRegion === 'all' || e.region === settings.proRegion).map((e) => e.season),
    ),
  ].sort((a, b) => b - a);

  return (
    <div className="setup">
      <label className="field">
        <span>Template draft</span>
        <select value={settings.templateId} onChange={(e) => onChange({ templateId: e.target.value })}>
          {TEMPLATES.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </label>
      {!tpl.verified && (
        <p className="note" role="note">
          <AlertTriangle size={16} aria-hidden className="note__icon" />
          <span>{tpl.note}</span>
        </p>
      )}

      <fieldset className="field">
        <legend>Sumber statistik</legend>
        <div className="seg">
          <button type="button" className={`seg__btn${!pro ? ' seg__btn--on' : ''}`} aria-pressed={!pro} onClick={() => onChange({ statSource: 'ranked' })}>
            Ranked
          </button>
          <button type="button" className={`seg__btn${pro ? ' seg__btn--on' : ''}`} aria-pressed={pro} onClick={() => onChange({ statSource: 'pro' })}>
            Pro MPL
          </button>
        </div>
      </fieldset>
      {pro && (
        <>
          {proError && (
            <p className="note" role="alert">
              {proError}
            </p>
          )}
          <div className="row">
            <label className="field">
              <span>Region</span>
              <select value={settings.proRegion} onChange={(e) => onChange({ proRegion: e.target.value as ProRegion })}>
                <option value="all">Semua (ID/PH/MY)</option>
                <option value="ID">Indonesia</option>
                <option value="PH">Filipina</option>
                <option value="MY">Malaysia</option>
              </select>
            </label>
            <label className="field">
              <span>Musim</span>
              <select
                value={String(settings.proSeason)}
                onChange={(e) => {
                  const v = e.target.value;
                  onChange({ proSeason: v === 'latest' || v === 'all' ? v : Number(v) });
                }}
              >
                <option value="latest">Terbaru</option>
                <option value="all">Semua musim</option>
                {seasons.map((s) => (
                  <option key={s} value={s}>
                    Season {s}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {banNote && (
            <p className="note" role="note">
              <AlertTriangle size={16} aria-hidden className="note__icon" />
              <span>{banNote}</span>
            </p>
          )}
          <p className="muted">Counter dan sinergi tetap memakai data ranked tier di bawah.</p>
        </>
      )}

      <div className="row">
        <label className="field">
          <span>{pro ? 'Tier (counter & sinergi)' : 'Tier'}</span>
          <select value={settings.tier} onChange={(e) => onChange({ tier: e.target.value as Tier })}>
            {tiers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Rentang data ranked</span>
          <select value={settings.days} onChange={(e) => onChange({ days: Number(e.target.value) })}>
            {days.map((d) => (
              <option key={d} value={d}>
                {d} hari
              </option>
            ))}
          </select>
        </label>
      </div>

      {settings.tier === 'glory' && (
        <p className="muted">Data Immortal tidak tersedia terpisah, memakai data Mythical Glory.</p>
      )}

      <fieldset className="field">
        <legend>Sisimu</legend>
        <div className="seg">
          {(['blue', 'red'] as Side[]).map((s) => (
            <button
              key={s}
              type="button"
              className={`seg__btn seg__btn--${s}${settings.side === s ? ' seg__btn--on' : ''}`}
              aria-pressed={settings.side === s}
              onClick={() => onChange({ side: s })}
            >
              {s === 'blue' ? 'Biru' : 'Merah'}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="field">
        <span>Lane yang kamu mainkan</span>
        <select value={settings.lane} onChange={(e) => onChange({ lane: e.target.value as Lane | 'all' })}>
          <option value="all">Semua lane</option>
          {LANES.map((l) => (
            <option key={l} value={l}>
              {LANE_LABEL[l]}
            </option>
          ))}
        </select>
      </label>

      <fieldset className="field">
        <legend>Mode</legend>
        <div className="seg">
          <button
            type="button"
            className={`seg__btn${settings.mode === 'live' ? ' seg__btn--on' : ''}`}
            aria-pressed={settings.mode === 'live'}
            onClick={() => onChange({ mode: 'live' })}
          >
            Draft sungguhan
          </button>
          <button
            type="button"
            className={`seg__btn${settings.mode === 'practice' ? ' seg__btn--on' : ''}`}
            aria-pressed={settings.mode === 'practice'}
            onClick={() => onChange({ mode: 'practice' })}
          >
            Latihan (2 tim)
          </button>
        </div>
      </fieldset>

      <div className="row row--center">
        <label className="check">
          <input
            type="checkbox"
            checked={settings.limitPool}
            onChange={(e) => onChange({ limitPool: e.target.checked })}
          />
          <span>Batasi rekomendasi ke hero pool-ku ({poolSize})</span>
        </label>
        <button type="button" className="btn btn--ghost" onClick={onManagePool}>
          Atur pool
        </button>
      </div>
    </div>
  );
}
