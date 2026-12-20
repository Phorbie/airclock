/** Short public-domain quotes and proverbs for the text widget. "Text — Author". */
export const QUOTES = [
  'Lost time is never found again. — Benjamin Franklin',
  'Well done is better than well said. — Benjamin Franklin',
  'One today is worth two tomorrows. — Benjamin Franklin',
  'Energy and persistence conquer all things. — Benjamin Franklin',
  'Dost thou love life? Then do not squander time, for that’s the stuff life is made of. — Benjamin Franklin',
  'Time is but the stream I go a-fishing in. — Henry David Thoreau',
  'Our life is frittered away by detail. Simplify, simplify. — Henry David Thoreau',
  'Go confidently in the direction of your dreams. — Henry David Thoreau',
  'It is not enough to be busy; so are the ants. The question is: what are we busy about? — Henry David Thoreau',
  'Write it on your heart that every day is the best day in the year. — Ralph Waldo Emerson',
  'The years teach much which the days never know. — Ralph Waldo Emerson',
  'Finish each day and be done with it. Tomorrow is a new day. — Ralph Waldo Emerson',
  'This time, like all times, is a very good one, if we but know what to do with it. — Ralph Waldo Emerson',
  'Better three hours too soon than a minute too late. — William Shakespeare',
  'What’s past is prologue. — William Shakespeare',
  'Love all, trust a few, do wrong to none. — William Shakespeare',
  'I wasted time, and now doth time waste me. — William Shakespeare',
  'Forever is composed of nows. — Emily Dickinson',
  '“Hope” is the thing with feathers that perches in the soul. — Emily Dickinson',
  'The future is purchased by the present. — Samuel Johnson',
  'Patience and diligence, like faith, remove mountains. — William Penn',
  'A journey of a thousand miles begins with a single step. — Lao Tzu',
  'Nature does not hurry, yet everything is accomplished. — Lao Tzu',
  'Well begun is half done. — Aristotle',
  'Little by little, one travels far. — Proverb',
  'Make hay while the sun shines. — Proverb',
  'There is no time like the present. — Proverb',
  'Time and tide wait for no one. — Proverb',
  'An inch of time is an inch of gold. — Chinese proverb',
  'Be not afraid of going slowly; be afraid only of standing still. — Chinese proverb',
  'Rome was not built in a day. — Proverb',
  'The morning hour has gold in its mouth. — Proverb',
];

/** A line's text and who said it, split at " — ". */
export function splitQuote(line: string): { text: string; by: string } {
  const i = line.lastIndexOf(' — ');
  return i > 0 ? { text: line.slice(0, i), by: line.slice(i + 3) } : { text: line, by: '' };
}
