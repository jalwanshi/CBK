import { workspaceCopy } from '../i18n/translations';
import { useEffect, useRef, useState } from 'react';
import { usePreferences } from '../context/PreferencesContext';
import { BottomSheet } from './BottomSheet';
import { Icon } from './Icon';

type Choice = { message: string; label?: string; danger: boolean };
export function useDecision() {
  const { lang, t } = usePreferences();
  const [choice, set] = useState<Choice | null>(null);
  const resolve = useRef<((ok: boolean) => void) | null>(null);
  useEffect(
    () => () => {
      resolve.current?.(false);
      resolve.current = null;
    },
    [],
  );
  function finish(ok: boolean) {
    const answer = resolve.current;
    resolve.current = null;
    set(null);
    answer?.(ok);
  }
  function ask(message: string, label?: string, danger = false) {
    if (resolve.current) return Promise.resolve(false);
    return new Promise<boolean>((done) => {
      resolve.current = done;
      set({ message, label, danger });
    });
  }
  const title = workspaceCopy[lang].confirm;
  const decision = (
    <BottomSheet
      open={!!choice}
      title={choice?.label === undefined ? 'SafarBook' : title}
      onClose={() => finish(false)}
    >
      {choice && (
        <div className="decision52" data-danger={choice.danger}>
          <div>
            <Icon
              name={choice.danger ? 'alert' : choice.label ? 'shield' : 'info'}
              size={24}
            />
            <p>{choice.message}</p>
          </div>
          <footer>
            {choice.label && (
              <button type="button" onClick={() => finish(false)}>
                {t.common.cancel}
              </button>
            )}
            <button type="button" onClick={() => finish(true)}>
              {choice.label || workspaceCopy[lang].ok}
            </button>
          </footer>
        </div>
      )}
    </BottomSheet>
  );
  return { ask, decision, title };
}
