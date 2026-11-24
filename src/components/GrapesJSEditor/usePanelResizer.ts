import { useEffect, useRef } from 'react';
import { LEFT_MAX, LEFT_MIN, RIGHT_MAX, RIGHT_MIN } from './constants';

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

// Owns the two draggable separators between the canvas and the side panels. The
// grid template is mutated imperatively (no React re-render) so dragging stays
// smooth; sidebar widths are held in refs and pushed onto the container style.
export function usePanelResizer(initialLeft = 220, initialRight = 288, onCommit?: () => void) {
  const mainRef = useRef<HTMLDivElement>(null);
  const leftHandleRef = useRef<HTMLDivElement>(null);
  const rightHandleRef = useRef<HTMLDivElement>(null);

  const leftWidthRef = useRef(initialLeft);
  const rightWidthRef = useRef(initialRight);

  // Invoke the freshest release handler without rebinding listeners.
  const onCommitRef = useRef(onCommit);
  onCommitRef.current = onCommit;

  useEffect(() => {
    const main = mainRef.current;
    const leftHandle = leftHandleRef.current;
    const rightHandle = rightHandleRef.current;
    if (!main || !leftHandle || !rightHandle) return;

    function applyLayout() {
      main!.style.gridTemplateColumns = `${leftWidthRef.current}px 8px 1fr 8px ${rightWidthRef.current}px`;
      leftHandle!.setAttribute('aria-valuenow', String(leftWidthRef.current));
      leftHandle!.setAttribute('aria-valuetext', `${leftWidthRef.current}px wide`);
      rightHandle!.setAttribute('aria-valuenow', String(rightWidthRef.current));
      rightHandle!.setAttribute('aria-valuetext', `${rightWidthRef.current}px wide`);
    }

    function attach(handle: HTMLElement, min: number, max: number) {
      const isLeft = handle === leftHandle;
      let dragging = false;
      let startX = 0;
      let startWidth = 0;

      handle.setAttribute('aria-orientation', 'horizontal');
      handle.setAttribute('aria-valuemin', String(min));
      handle.setAttribute('aria-valuemax', String(max));

      const setDragging = (on: boolean) => {
        handle.classList.toggle('is-dragging', on);
        document.body.classList.toggle('nosel', on);
      };

      const currentWidth = () => (isLeft ? leftWidthRef.current : rightWidthRef.current);

      const onPointerDown = (e: PointerEvent) => {
        if (e.button !== 0) return;
        e.preventDefault();
        handle.setPointerCapture?.(e.pointerId);
        startX = e.clientX;
        startWidth = currentWidth();
        dragging = true;
        setDragging(true);
      };

      const onPointerMove = (e: PointerEvent) => {
        if (!dragging || e.buttons !== 1) return;
        const dx = e.clientX - startX;
        const next = clamp(startWidth + (isLeft ? dx : -dx), min, max);
        if (isLeft) leftWidthRef.current = next;
        else rightWidthRef.current = next;
        applyLayout();
      };

      const endDrag = (pointerId?: number) => {
        if (!dragging) return;
        if (pointerId != null && handle.hasPointerCapture?.(pointerId)) {
          try {
            handle.releasePointerCapture(pointerId);
          } catch {
            /* pointer already released */
          }
        }
        dragging = false;
        setDragging(false);
        // Canvas width changed; let the editor recompute its frame size.
        onCommitRef.current?.();
      };

      const onPointerUp = (e: PointerEvent) => endDrag(e.pointerId);
      const onCancel = (e: PointerEvent) => endDrag(e.pointerId);

      const onKeyDown = (e: KeyboardEvent) => {
        const grow = isLeft ? e.key === 'ArrowRight' : e.key === 'ArrowLeft';
        const shrink = isLeft ? e.key === 'ArrowLeft' : e.key === 'ArrowRight';
        let step = 0;
        if (grow) step = 20;
        else if (shrink) step = -20;
        else if (e.key === 'Home') step = min - currentWidth();
        else if (e.key === 'End') step = max - currentWidth();
        else return;
        e.preventDefault();
        const next = clamp(currentWidth() + step, min, max);
        if (isLeft) leftWidthRef.current = next;
        else rightWidthRef.current = next;
        applyLayout();
        onCommitRef.current?.();
      };

      handle.addEventListener('pointerdown', onPointerDown);
      handle.addEventListener('pointermove', onPointerMove);
      handle.addEventListener('pointerup', onPointerUp);
      handle.addEventListener('keydown', onKeyDown);
      window.addEventListener('pointerup', onPointerUp);
      window.addEventListener('pointercancel', onCancel);

      return () => {
        handle.removeEventListener('pointerdown', onPointerDown);
        handle.removeEventListener('pointermove', onPointerMove);
        handle.removeEventListener('pointerup', onPointerUp);
        handle.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onCancel);
        endDrag();
      };
    }

    const detachLeft = attach(leftHandle, LEFT_MIN, LEFT_MAX);
    const detachRight = attach(rightHandle, RIGHT_MIN, RIGHT_MAX);

    applyLayout();

    return () => {
      detachLeft();
      detachRight();
    };
  }, []);

  return { mainRef, leftHandleRef, rightHandleRef };
}
