/**
 * Button Run theme layer: which house characters play which part, and every name and line
 * of text the player reads. The rules (`rules.ts`) never see any of this, so the names
 * and art can be swapped without touching balance.
 */
import { CLAN, TOYS, type Character } from '~/lore/house';
import type { ButtonKind } from './rules';
import type { OverCause } from './simulation';

export const GAME_TITLE = 'Button Run';
export const TAGLINE = 'The mice dropped the toy box\'s buttons all over the kitchen floor. Bring them home.';

export const CAST: { car: Character; mouse: Character; top: Character } = {
  car: TOYS.pullbackRacer,
  mouse: CLAN.scamp,
  top: TOYS.hummingTop,
};

export const BUTTON_NAMES: Record<ButtonKind, string> = {
  shirt: 'Shirt button',
  coat: 'Coat button',
  brass: 'Brass button',
  pearl: 'Pearl button',
  cufflink: 'Gold cufflink',
  brooch: "Grandma's brooch",
};

/** The run starts when the lights go out. */
const FIRST_HOUR = 21;

/** The oven clock for an hour of the run (0 = the first): "9 PM", "12 AM", "3 AM". */
export function hourLabel(hour: number): string {
  const h = (FIRST_HOUR + hour) % 24;
  const twelve = h % 12 === 0 ? 12 : h % 12;
  return `${twelve} ${h < 12 ? 'AM' : 'PM'}`;
}

/** The same hour as the oven clock shows it: "21:00". */
export function clockFace(hour: number): string {
  return `${String((FIRST_HOUR + hour) % 24).padStart(2, '0')}:00`;
}

/** Which night of the run this hour falls in: 1 for the first 24 hours, then 2, and so on. */
export function nightOf(hour: number): number {
  return Math.floor(hour / 24) + 1;
}

export const OVER_TITLE: Record<OverCause, string> = {
  caught: 'Caught by a Scamp',
  spun: 'Spun out by the Humming Top',
};

export const HOW_TO_PLAY = [
  { title: 'Take the button', text: 'Up or W is gas, Left and Right steer. Or hold a finger on the floor and the car drives to it.' },
  { title: 'Knot their tails', text: 'Every button brings out one more mouse. Two mice that touch knot their tails and leave.' },
  { title: 'Cash the knots', text: 'Each knotted mouse multiplies your next button, up to 5 times. Space calls the Humming Top, once.' },
];
