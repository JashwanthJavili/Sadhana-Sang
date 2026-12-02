import React from 'react';

/** A quiet "nothing here yet" message: plain text on the page, no card around it. */
const EmptyNote: React.FC<{
  icon?: React.ElementType;
  title: string;
  hint?: string;
  action?: React.ReactNode;
  className?: string;
}> = ({ icon: Icon, title, hint, action, className = 'py-14' }) => (
  <div className={`flex flex-col items-center px-4 text-center ${className}`}>
    {Icon && <Icon size={28} strokeWidth={1.6} className="text-maroon-900/30" aria-hidden="true" />}
    <p className={`${Icon ? 'mt-3 ' : ''}text-[15px] font-semibold text-maroon-900`}>{title}</p>
    {hint && <p className="mt-1 max-w-[19rem] text-sm leading-relaxed text-maroon-900/60">{hint}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
);

export default EmptyNote;
