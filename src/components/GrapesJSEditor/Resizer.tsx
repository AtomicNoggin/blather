import type { RefObject } from 'react';

interface ResizerProps {
  handleRef: RefObject<HTMLDivElement>;
  label: string;
  /** Additional class hook (e.g. a view-transition marker) on the handle. */
  extraClassName?: string;
}

// Draggable separator between the canvas and a side panel. Behavior is wired
// imperatively by usePanelResizer via the forwarded handleRef; this component
// only renders the focusable separator element.
export function Resizer({ handleRef, label, extraClassName }: ResizerProps) {
  return (
    <div
      ref={handleRef}
      className={`panel-resizer${extraClassName ? ` ${extraClassName}` : ''}`}
      role="separator"
      tabIndex={0}
      aria-label={label}
    />
  );
}
