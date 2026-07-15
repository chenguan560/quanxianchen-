import { useState, type ReactNode } from 'react';

interface CollapsibleSectionProps {
  title: string;
  defaultOpen?: boolean;
  children: ReactNode;
  actions?: ReactNode;
}

export default function CollapsibleSection({
  title,
  defaultOpen = true,
  children,
  actions,
}: CollapsibleSectionProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className={`collapsible-section ${open ? 'is-open' : 'is-closed'}`}>
      <button
        className="collapsible-header"
        onClick={() => setOpen(!open)}
        title={open ? '收起' : '展开'}
        type="button"
      >
        <span className="collapsible-chevron">{open ? '▼' : '▶'}</span>
        <span className="collapsible-title">{title}</span>
        {actions && <span className="collapsible-actions">{actions}</span>}
      </button>
      {open && <div className="collapsible-body">{children}</div>}
    </div>
  );
}
