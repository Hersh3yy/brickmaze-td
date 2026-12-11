// Every character that gets generated art, with the words the image model is given.
// One entry per look: BrickMaze TD and Hallway Siege share them (see app/lore/art.ts).
// Originality: folk toy archetypes and house mice only, no names or designs from any
// film, game or toy line.

/** The house style, added to every prompt. Hex colours match app/lore/house.ts. */
export const STYLE = `
Single game sprite for a cozy browser game where toys in a family house fight mice from the walls at night.
Art style: crisp retro pixel art, chunky square pixels about 48 art pixels tall, no anti-aliasing, no blur, no dithering noise.
Every shape has a 1-pixel dark ink outline in #1A1420. Flat colours, each with one lighter and one darker shade, light from the top left.
Strict side profile: the character faces RIGHT (its nose or front points to the right edge of the image).
One character only, centred, whole body visible with empty space all round.
Background: one flat solid magenta #FF00FF colour, nothing else on it, no floor, no shadow, no scenery.
No text, no logo, no border, no frame. Original design, not based on any film, game or toy brand.`;

/** id: file and key name; prompt: what to draw. */
export const CAST = [
  // The Night Shift: toys
  {
    id: 'clockworkCorporal',
    prompt: 'A green plastic toy army man (olive green #6E8B3D, light #A3BC62, dark #465C25) standing on a small round plastic base, helmet on, firing a rifle from the hip towards the right, a brass wind-up key sticking out of his back.',
  },
  {
    id: 'marbleTipper',
    prompt: 'A small toy dump truck: red cab (#D64545) with light blue windows at the LEFT end, a yellow (#F2C230) tipping bed raised at an angle over the black rubber wheels, the bed full of colourful glass marbles, one marble rolling off the open tailgate at the RIGHT end.',
  },
  {
    id: 'hummingTop',
    prompt: 'A spinning top standing upright on its steel tip: wide body striped red (#E8553E) and cream (#F8F1E4) with small red dots, a blue (#2B6CB0) lower cone, a short wooden handle with a brass knob on top. Perfectly upright, not tilted, two tiny hum lines beside it.',
  },
  {
    id: 'longneck',
    prompt: 'A blue plastic toy long-necked dinosaur (blue #3E7CC0, light #8EC0F0, dark #24507F) on four sturdy legs, long neck rising up and forward to the right, tail down to the floor behind on the left, three darker spots along its back, blunt snout with mouth open as if spitting a cherry stone.',
  },
  {
    id: 'tinDartbot',
    prompt: 'A boxy wind-up tin toy robot (silver tin #C9CFD8, darker #8B8B95), square head with two round lamp eyes and a mouth grille, short antenna with a small bulb, red shoulders, a fat launcher tube built into its chest pointing right with a dart tipped by a red suction cup, a brass winding key on its back.',
  },
  {
    id: 'bigRex',
    prompt: 'A chunky green plastic toy T-Rex (body #4F8A3A, light #9BC97A, dark #2F5A22) walking to the right, jaws open showing small white teeth, tiny arms, three blue painted spots on its back, thick tail out behind on the left.',
  },
  {
    id: 'tinTitan',
    prompt: 'A boxy wind-up tin toy mech walking to the right on two tin legs: silver tin body (#C9CFD8) with a toy-blue (#5FB0E8) painted chest, a small red missile pod on its shoulder, a long dark cannon on the other shoulder pointing right, a yellow visor on the right side of its head, a big brass winding key on its back on the left.',
  },
  // The Wainscot Clan: mice and rats
  {
    id: 'scamp',
    prompt: 'A brown house mouse (#9A7356, light #C29C7C, dark #644733) walking on all fours to the right, one round pink (#E8A0A8) ear, pointed snout with a pink nose and whiskers, pink tail curving behind on the left.',
  },
  {
    id: 'nibbler',
    prompt: 'A small young grey mouse (#8E8A86) with one oversized round pink ear, big eye, tiny body, scampering on all fours to the right, short pink tail.',
  },
  {
    id: 'capshield',
    prompt: 'A brown house mouse walking on its hind legs to the right, wearing a silver sewing thimble as a helmet, holding a round crimped bottle cap (red and silver) in front of it as a shield, pink tail behind.',
  },
  {
    id: 'scurrier',
    prompt: 'A lean sandy-brown (#B08A5E) mouse running fast to the right, stretched out low, ears flat back, a very long pink tail, three short white speed lines behind it.',
  },
  {
    id: 'sugarlump',
    prompt: 'A fat round brown mouse waddling on all fours to the right, a big white sugar cube tied onto its back with a piece of red string, pink ear and tail.',
  },
  {
    id: 'cellarKing',
    prompt: 'A big dark grey cellar rat (#5E5A63, light #8C8792, dark #3A3640) walking on all fours to the right, long pointed snout, big yellow front teeth, a nick missing from its ear, a crown made from a crimped golden bottle cap (#F2C230) on its head, long scaly pink tail behind.',
  },
  {
    id: 'gnawer',
    prompt: 'A big grey cellar rat (#6F6B73, light #9C97A2, dark #45414A) walking on all fours to the right, long pointed snout, big yellow front teeth, a nick missing from its ear, scruffy fur, long scaly pink tail behind. No hat, no crown.',
  },
  {
    id: 'paperPilot',
    prompt: 'A small brown mouse wearing brass goggles and a red scarf streaming back, riding on top of a folded white paper plane with faint blue ruled lines, the plane flying to the right, nose of the plane pointing right.',
  },
  {
    id: 'herald',
    prompt: 'A brown house mouse marching on its hind legs to the right, holding a wooden toothpick straight up high above its head with a small red pennant flag on top.',
  },
  {
    id: 'mendwife',
    prompt: 'An old grey-brown mouse with spectacles and a violet (#8E5BB8) shawl over its back, walking to the right on its hind legs, dragging a roll of beige sticking plaster tape behind it on the left.',
  },
  {
    id: 'spitballer',
    prompt: 'A brown house mouse (#9A7356) sitting up on its hind legs facing right, cheeks puffed full, a straight red and white striped drinking straw in its mouth pointing forward to the right, pink ear and tail.',
  },
  // Ball Dash: the rider and his ball are drawn apart so the ball can turn under him.
  {
    id: 'ballRider',
    prompt: 'A green plastic toy army man (olive green #6E8B3D, light #A3BC62, dark #465C25) with a helmet, standing upright with both feet together on tiptoe, both arms stretched out sideways for balance, a brass wind-up key on his back, facing right. No base, no ball, nothing under his feet.',
  },
  {
    id: 'basketball',
    prompt: 'An orange toy basketball (#E8772E, light #F6A764, dark #B5531A) with dark brown seams (#3A1E12): one curved seam and one straight seam, a small white glint at the top left. Seen straight on, perfectly round. Ignore the facing rule: it is a ball.',
  },
  {
    id: 'ballCorporal',
    prompt: 'A green plastic toy army man (olive green #6E8B3D) with a helmet, balancing on top of an orange toy basketball (#E8772E) with dark seams, arms stretched out for balance, a brass wind-up key on his back, the ball rolling to the right.',
  },
  {
    id: 'sprungTrap',
    prompt: 'A wooden mousetrap seen from the side: flat light wooden board (#C9955A, dark #8A5A2E), a steel snap bar (#A9B1BC) raised up high and ready, a little yellow cube of cheese (#F2C230) on the catch at the right end. No mouse.',
  },
];
