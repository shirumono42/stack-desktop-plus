import { t } from '../../i18n';
import { formatCount } from '../../utils/formatters';

export function ResultCount({ count }: { count: number }) {
  return (
    <div className="mono text-xs text-gray-400">
      {count === 1
        ? t('{count} result', { count: formatCount(count) })
        : t('{count} results', { count: formatCount(count) })}
    </div>
  );
}
