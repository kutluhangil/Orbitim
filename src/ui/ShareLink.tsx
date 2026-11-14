import { useEffect, useState } from 'react';
import { Check, Link2 } from 'lucide-react';
import { useSimTime } from '../scene/useSimTime';
import { SATELLITE_GROUPS, useSatelliteGroups } from '../scene/satelliteGroups';
import { useFlight } from '../flight/useFlight';
import { useViewSettings } from '../scene/viewSettings';
import { replaceShareState, shareUrl, type ShareState } from '../lib/urlState';
import { useTranslation } from './i18n';

const DEFAULT_GROUPS = SATELLITE_GROUPS.filter((g) => g.defaultOn).map((g) => g.id);

/** Snapshot of everything the URL carries, taken at the instant of the click. */
function currentState(): ShareState {
  const time = useSimTime.getState();
  const enabled = useSatelliteGroups.getState().enabled;
  const isDefault =
    enabled.length === DEFAULT_GROUPS.length && enabled.every((id) => DEFAULT_GROUPS.includes(id));
  return {
    date: time.date,
    multiplier: time.multiplier,
    playing: time.playing,
    groups: isDefault ? null : enabled,
    body: useFlight.getState().target,
    mode: useViewSettings.getState().mode
  };
}

type Status = 'idle' | 'copied' | 'address-bar';

interface ShareLinkProps {
  /** Embedded mode strips outer pill chrome when hosted inside a grouped glass bar. */
  embedded?: boolean;
}

export function ShareLink({ embedded = false }: ShareLinkProps) {
  const [status, setStatus] = useState<Status>('idle');
  const { t } = useTranslation();

  useEffect(() => {
    if (status === 'idle') return;
    const timer = window.setTimeout(() => setStatus('idle'), 2400);
    return () => window.clearTimeout(timer);
  }, [status]);

  const share = async () => {
    const state = currentState();
    replaceShareState(state);
    try {
      await navigator.clipboard.writeText(shareUrl(state));
      setStatus('copied');
    } catch {
      setStatus('address-bar');
    }
  };

  const label = status === 'copied' ? t('linkCopied') : status === 'address-bar' ? t('inAddressBar') : t('shareView');

  return (
    <button
      type="button"
      onClick={share}
      aria-label={t('shareView')}
      className={
        embedded
          ? 'flex h-8 items-center gap-1.5 rounded-full px-3 text-[11px] font-medium tracking-wide text-white/75 transition-colors hover:bg-white/[0.09] hover:text-white'
          : 'apple-glass-pill pointer-events-auto flex h-10 items-center gap-2 rounded-full border px-3.5 text-[11px] font-medium tracking-wide text-white/80 transition-colors hover:text-white'
      }
    >
      {status === 'copied' ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Link2 className="h-3.5 w-3.5" />}
      <span>{status === 'idle' && embedded ? label.split(' ')[0] : label}</span>
    </button>
  );
}
