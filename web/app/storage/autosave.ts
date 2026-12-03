// When to write a run in progress. Games call `schedule()` whenever something worth keeping
// changed; the write happens a moment later, at most once per `delayMs`. Closing, reloading
// or hiding the tab writes at once, because that may be the last chance (mobile browsers
// often kill a hidden tab without another event).

export interface Autosaver {
  /** Something changed: write soon. */
  schedule(): void;
  /** Write now if anything is pending. */
  flush(): void;
  /** Stop listening and drop anything pending (call on unmount, after a final flush). */
  dispose(): void;
}

export function createAutosaver(write: () => void, delayMs = 500): Autosaver {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending = false;

  function flush() {
    clearTimeout(timer);
    timer = undefined;
    if (!pending) return;
    pending = false;
    write();
  }

  function schedule() {
    pending = true;
    if (timer === undefined) timer = setTimeout(flush, delayMs);
  }

  const onHide = () => {
    if (document.visibilityState === 'hidden') flush();
  };
  const hasWindow = typeof window !== 'undefined';
  if (hasWindow) {
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHide);
  }

  return {
    schedule,
    flush,
    dispose() {
      clearTimeout(timer);
      timer = undefined;
      pending = false;
      if (hasWindow) {
        window.removeEventListener('pagehide', flush);
        document.removeEventListener('visibilitychange', onHide);
      }
    },
  };
}
