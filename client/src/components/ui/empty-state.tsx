import React from "react";

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: {
    label: string;
    onClick: () => void;
  };
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  action,
}) => (
  <div className="flex flex-col items-center justify-center gap-4 rounded-2xl border border-border bg-background py-16 px-6 text-center">
    {icon && <div className="text-4xl opacity-40">{icon}</div>}
    <div>
      <h3 className="text-lg font-bold text-foreground">{title}</h3>
      {description && (
        <p className="mt-2 text-sm text-muted-foreground">{description}</p>
      )}
    </div>
    {action && (
      <button
        type="button"
        onClick={action.onClick}
        className="mt-4 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-accent focus:ring-offset-2"
      >
        {action.label}
      </button>
    )}
  </div>
);

export default EmptyState;
