import { workspaceCopy } from '../i18n/translations';
import { usePreferences } from '../context/PreferencesContext';
import { Icon } from './Icon';

export function DirectorySearch({
  value,
  change,
  count,
  total,
  label,
  hint,
}: {
  value: string;
  change: (v: string) => void;
  count: number;
  total: number;
  label: string;
  hint: string;
}) {
  const { t, lang } = usePreferences();
  return (
    <div className="directory52">
      <div>
        <strong>{label}</strong>
        <output aria-live="polite">
          {count} / {total}
        </output>
      </div>
      <div className="field52">
        <Icon name="search" size={18} />
        <input
          type="search"
          aria-label={hint}
          placeholder={hint}
          value={value}
          onChange={(e) => change(e.currentTarget.value)}
        />
        {value && (
          <button type="button" onClick={() => change('')}>
            {t.common.clear}
          </button>
        )}
      </div>
      {count === 0 && value && label !== t.customers.title && (
        <p role="status">
          {workspaceCopy[lang].empty}
        </p>
      )}
    </div>
  );
}
