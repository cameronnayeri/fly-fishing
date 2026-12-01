// The lighthouse keeper at Turquoise Cove: where he is, and what he says. Plain data.
//
// Written to be read slowly: plain sentences, physical detail, no jokes at anyone's
// expense, no winking at the player. Lines with no speaker are what you notice.

/** The lighthouse, in island squares (on the point east of the start). */
export const KEEPER = { gx: 257, gy: 447, talk: 7 }; // talk: how close the boat must be, in squares

export interface Line {
  who?: 'KEEPER';
  text: string;
}

const k = (text: string): Line => ({ who: 'KEEPER', text });
const n = (text: string): Line => ({ text });

/** The first time you tie up. He gives you the book and the chart. */
export const FIRST: Line[] = [
  n('The door is open a hand\'s width. Inside, a man in a wool jumper is winding the lamp\'s clockwork with both hands, the way you would wring out a towel.'),
  k('You came in on the slack tide. Most people come in on the flood and hit the bar.'),
  n('He finishes the turn he is on before he looks at you.'),
  k('I keep the light, and I keep a record. Of the light, and of what lives under it. The light is easier.'),
  n('He takes a book bound in oilcloth from a shelf. The first pages are ruled by hand in brown ink. Most of them are empty.'),
  k('Write down what you catch. Not what you think you caught. Bring it back and I will look at it.'),
  k('And this. The chart is old, but the island has not moved.'),
];

/** What he says as he hands over each milestone's gifts, by the number of kinds. */
export const GIFTS: Record<number, Line[]> = {
  1: FIRST,
  3: [
    n('He turns the pages with the back of his finger, as if they might still be wet.'),
    k('Three kinds. My father fished the cove with a popper. He said the noise did the work and he only had to wait.'),
    k('It has been in the drawer since he stopped. Take it out of the drawer.'),
  ],
  5: [
    k('You throw them back because you have nowhere to put them.'),
    n('He drags a chest out from under the stairs. The inside smells of tin and old ice.'),
    k('It held ice for the lamp oil once. Nobody could tell me why the oil needed ice. It is yours.'),
  ],
  8: [
    k('Eight. You hurry. Everybody hurries the first year.'),
    n('He sets a small lead jig on the table between you, very carefully, the way you would set down a chess piece.'),
    k('This one sinks slowly. Let it.'),
  ],
  12: [
    n('He reads the night entries twice.'),
    k('So you have been out after dark. Your lamp is a candle in a jar.'),
    k('This is a storm lantern. It belonged to the keeper before me. He was not a careful man, but he was careful with this.'),
  ],
  16: [
    k('There is a way of looking at the water that shows you where the fish are. I never had it.'),
    n('He tears four pages from the back of his own log and folds them once.'),
    k('So I wrote down every place I ever saw one. It comes to the same thing, if you are patient.'),
  ],
  21: [
    n('He is quiet for a long time with the book open in front of him. Outside, the lamp turns and the room goes light and dark.'),
    k('That is more than I found in eleven years.'),
    k('There is a second motor in the boathouse, and the hold off the old supply boat. I was keeping them for a reason. I have forgotten what it was.'),
  ],
  28: [
    k('Twenty-eight.'),
    n('He takes a key from a nail by the door. It is warm from the room.'),
    k('The stairs go up past the lamp. I have not been up in some time. The view is the only thing on this island that does not need writing down.'),
  ],
};

/** When you have filled the whole book. */
export const ALL: Line[] = [
  n('He closes the book, and then, after a moment, opens it again at the first page.'),
  k('All of them.'),
  k('I thought the record would feel finished. It feels like the light. It goes round, and it comes back, and it is still on.'),
];

/** Things he says when there is nothing new, picked by how far along you are and the time of day. */
export const IDLE: { day: string[]; night: string[] } = {
  day: [
    'The tide is turning. You can hear it in the stones before you see it.',
    'The canyon fish come back the way they went. Watch the water, not the fish.',
    'In the swamp, everything is a little late. Do not wait for the beat. Wait for the gap after it.',
    'The falls are faster than you think. Then they are faster than that.',
    'Up at the summit the water is so still the beat seems to stop. It does not stop.',
    'Nobody has caught anything on the island in the sky. Nobody has been. You understand those are different things.',
    'The town keeps its koi like it keeps its clocks: names for every one, and none of them right.',
  ],
  night: [
    'The lamp has two speeds. Nobody has ever asked me why.',
    'The gorge is the same at night. It is the rest of the island that changes to match it.',
    'At night, the big ones come up to look at the lamp. I do not know what they think it is.',
    'Keep your lantern low on the water. They come to the edge of the light and no further.',
  ],
};

/** Selling, and the shop. */
export const SELL_LINE = 'He weighs each one on a brass scale, writes the weight in a column, and pays you out of a biscuit tin.';
export const NOTHING_TO_SELL = 'Your cooler is empty. He looks at it, and then at you, and goes back to the lamp.';
export const SHOP_LINE = 'On the shelf behind him: things he has not needed for a long time.';
