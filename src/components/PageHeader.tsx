import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeftIcon } from './Icons';
import { usePreferences } from '../context/PreferencesContext';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  backTo?: string;
  backLabel?: string;
  action?: ReactNode;
}

export function PageHeader({
  title,
  subtitle,
  backTo = '/more',
  backLabel,
  action,
}: PageHeaderProps) {
  const { t } = usePreferences();

  return (
    <header className="space-y-3">
      {backTo ? (
        <Link
          to={backTo}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl px-2 -ml-2 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-[#0B1F3A] dark:text-slate-300 dark:hover:bg-[#122D52] dark:hover:text-[#D4A24C]"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>{backLabel ?? t.nav.more}</span>
        </Link>
      ) : null}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#0B1F3A] dark:text-slate-100">
            {title}
          </h1>
          {subtitle ? (
            <p className="text-sm text-slate-600 dark:text-slate-300">{subtitle}</p>
          ) : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </header>
  );
}
