import { Badge } from '../ui/Badge';
import { formatKey, formatSource } from '../../utils/formatters';
import { t } from '../../i18n';
import type { Asset } from '../../types';

export function KeyBadge({ asset }: { asset: Asset }) {
  if (!asset.keyNote) return <Badge tone="muted">--</Badge>;
  const fromFilename = asset.keySource === 'filename';
  return (
    <Badge
      tone={fromFilename ? 'neutral' : 'outline'}
      title={t('Key source: {source}', {
        source: asset.keySource ? formatSource(asset.keySource) : t('unknown'),
      })}
    >
      {formatKey(asset.keyNote, asset.keyScale)}
    </Badge>
  );
}
