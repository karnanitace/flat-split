import React from 'react';

export interface SplitPart {
  key: string;
  value: number;
  tone?: 'you' | 'positive' | 'negative';
}

interface SplitLineProps {
  parts: SplitPart[];
  /** Says in words what the line shows. */
  label: string;
  className?: string;
}

/** FlatSplit's signature: one line, divided by how an amount is shared. */
export default function SplitLine({ parts, label, className = '' }: SplitLineProps) {
  const visible = parts.filter((p) => p.value > 0);

  return (
    <div className={`split-line ${className}`} role="img" aria-label={label}>
      {visible.length === 0 ? (
        <span className="split-line__part split-line__part--empty" />
      ) : (
        visible.map((part) => (
          <span
            key={part.key}
            className={`split-line__part ${part.tone ? `split-line__part--${part.tone}` : ''}`}
            style={{ flexGrow: part.value }}
          />
        ))
      )}
    </div>
  );
}
