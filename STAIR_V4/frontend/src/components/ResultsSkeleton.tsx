import React from 'react';

export const ResultsSkeleton: React.FC<{ count: number }> = ({ count }) => {
  const items = Array.from({ length: Math.min(Math.max(count, 1), 5) });

  return (
    <div className="space-y-4" aria-label="Loading search results">
      {items.map((_, idx) => (
        <div
          key={idx}
          className="animate-pulse rounded-xl border border-border bg-surface p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="h-6 w-10 rounded-md bg-sidebar" />
              <div className="h-6 w-28 rounded-md bg-sidebar" />
              <div className="h-6 w-24 rounded-md bg-sidebar" />
            </div>
            <div className="h-7 w-28 rounded-lg bg-sidebar" />
          </div>
          <div className="mt-4 h-3.5 w-2/3 rounded bg-sidebar" />
          <div className="mt-2.5 h-6 w-1/2 rounded bg-sidebar" />
          <div className="mt-4 space-y-2 rounded-r-lg border-l-2 border-border bg-canvas/70 px-4 py-3">
            <div className="h-3 w-full rounded bg-sidebar" />
            <div className="h-3 w-11/12 rounded bg-sidebar" />
            <div className="h-3 w-4/5 rounded bg-sidebar" />
          </div>
          <div className="mt-4 flex items-center gap-2 border-t border-border pt-3">
            <div className="h-5 w-24 rounded bg-sidebar" />
            <div className="h-5 w-28 rounded bg-sidebar" />
          </div>
        </div>
      ))}
    </div>
  );
};
