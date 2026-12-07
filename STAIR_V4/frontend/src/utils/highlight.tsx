import React from 'react';

const STOP_WORDS = new Set([
  'a', 'an', 'and', 'are', 'as', 'at', 'be', 'by', 'do', 'does', 'for',
  'from', 'how', 'in', 'into', 'is', 'it', 'of', 'on', 'or', 'that', 'the',
  'their', 'this', 'to', 'what', 'when', 'where', 'which', 'why', 'with',
]);

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function highlightPassage(text: string, query: string): React.ReactNode {
  const rawTerms = query
    .toLowerCase()
    .match(/[a-z0-9]+/g)
    ?.filter((term) => term.length >= 2 && !STOP_WORDS.has(term));

  if (!rawTerms || rawTerms.length === 0) {
    return text;
  }

  const uniqueTerms = Array.from(new Set(rawTerms)).sort(
    (a, b) => b.length - a.length
  );
  const pattern = new RegExp(`\\b(${uniqueTerms.map(escapeRegExp).join('|')})\\b`, 'gi');
  const parts = text.split(pattern);

  if (parts.length <= 1) {
    return text;
  }

  const termSet = new Set(uniqueTerms);

  return parts.map((part, index) => {
    if (termSet.has(part.toLowerCase())) {
      return (
        <mark
          key={index}
          className="rounded-sm bg-accent-soft px-0.5 font-medium text-accent"
        >
          {part}
        </mark>
      );
    }
    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
}
