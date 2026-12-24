import { useEffect, useState } from 'react';
import { api } from './api';

const DAY = 24 * 60 * 60_000;

/** Looks once a day, and shows itself only when there is a newer version. Nothing is installed without a click. */
export function Update({ onSay }: { onSay(m: unknown): void }) {
  const [version, setVersion] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    // Being offline is no news.
    const look = () => void api.newerVersion().then(setVersion, () => {});
    look();
    const t = setInterval(look, DAY);
    return () => clearInterval(t);
  }, []);
  if (!version) return null;
  const install = () => {
    setBusy(true);
    api
      .installUpdate()
      .catch((e) => onSay(`The update failed. ${e}`))
      .finally(() => setBusy(false));
  };
  return (
    <button
      type="button"
      className="btn sm"
      disabled={busy}
      title="Installs it and starts Sift again"
      onClick={install}
    >
      {busy ? 'Updating' : `Update to ${version}`}
    </button>
  );
}
