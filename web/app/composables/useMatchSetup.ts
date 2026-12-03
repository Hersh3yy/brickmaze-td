import type { DifficultyId, MapLayoutId } from '~/game/domain/types';
import { loadSetup, updateSetup } from '~/game/services/saves';

// What the lobby picked, so /play knows which map and difficulty to start. Kept in the
// `brickmaze:setup` record, so a reload of /play or a new visit starts from the same picks.
export function useMatchSetup() {
  const selectedMap = useState<MapLayoutId>('match-setup-map', () => loadSetup().map);
  const selectedDifficulty = useState<DifficultyId>('match-setup-difficulty', () => loadSetup().difficulty);

  /** Write the current picks. The lobby calls it when a match starts. */
  function saveSetup() {
    updateSetup({ map: selectedMap.value, difficulty: selectedDifficulty.value });
  }

  return { selectedMap, selectedDifficulty, saveSetup };
}
