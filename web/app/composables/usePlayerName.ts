// The player's name for all the toy-house games, chosen once on the home screen and kept
// in this browser (localStorage) until a scores server exists. The future Rust server will
// know people by this name, so keep the rules simple and the same on both sides.

const STORAGE_KEY = 'toyhouse.username';
export const NAME_MIN = 2;
export const NAME_MAX = 20;
const NAME_PATTERN = /^[\p{L}\p{N} _-]+$/u;

/** Trimmed name, or an error in plain words. */
export function checkPlayerName(raw: string): { ok: true; name: string } | { ok: false; error: string } {
  const name = raw.trim().replace(/\s+/g, ' ');
  if (name.length < NAME_MIN) return { ok: false, error: `At least ${NAME_MIN} characters.` };
  if (name.length > NAME_MAX) return { ok: false, error: `At most ${NAME_MAX} characters.` };
  if (!NAME_PATTERN.test(name)) return { ok: false, error: 'Letters, numbers, spaces, - and _ only.' };
  return { ok: true, name };
}

function readSaved(): string {
  try {
    return globalThis.localStorage?.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function usePlayerName() {
  const name = useState<string>('toyhouse-username', () => readSaved());

  function save(raw: string): string | null {
    const res = checkPlayerName(raw);
    if (!res.ok) return res.error;
    name.value = res.name;
    try {
      globalThis.localStorage?.setItem(STORAGE_KEY, res.name);
    } catch {
      // Blocked storage: the name still holds for this visit.
    }
    return null;
  }

  return { name, save };
}
