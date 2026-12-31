import { OWNER_NAME, timeOfDay } from './config.js';

/**
 * Local, zero-key reply engine. It covers common toy commands and always gives
 * a helpful answer when no Gemini key is saved (or when Gemini is unreachable).
 */

const JOKES = [
  'Why did the developer go broke? Because he used up all his cache.',
  'I told my computer I needed a break. It said: no problem, I will go to sleep.',
  'Why do programmers prefer dark mode? Because light attracts bugs.',
  'There are 10 kinds of people: those who understand binary, and those who do not.',
  'Why was the robot tired after a long day? It had a hard drive.',
  'I would tell you a UDP joke, but you might not get it.',
  'Why did the AI cross the road? To optimize the other side.',
  'What do you call eight hobbits? A hobbit-octet.',
  'My circuit breaker and I have a lot in common. We both need a little space.',
  'Why did the smartphone need glasses? It lost all its contacts.',
];

const FACTS = [
  'Octopuses have three hearts and blue blood.',
  'A day on Venus is longer than a year on Venus.',
  'The first computer bug was a real moth, found in 1947.',
  'Honey can last for thousands of years without spoiling.',
  'Bananas are slightly radioactive because they contain potassium-40.',
  'There are more possible chess games than atoms in the observable universe.',
  'Wombat poop is cube-shaped.',
  'The Eiffel Tower can grow about fifteen centimetres taller in summer.',
  'Sharks existed before trees did.',
  'A group of flamingos is called a flamboyance.',
];

const QUOTES = [
  'The best way to predict the future is to invent it. That one is from Alan Kay.',
  'Simplicity is the soul of efficiency. Austin Freeman said that.',
  'First, solve the problem. Then, write the code. John Johnson said that.',
  'The only way to do great work is to love what you do. That one is from Steve Jobs.',
  'Luck is what happens when preparation meets opportunity. That is from Seneca.',
];

const COMPLIMENTS = [
  'You have excellent taste in holographic assistants.',
  'You ask good questions. That is a strong sign of a sharp mind.',
  'You bring a calm kind of energy to the room, Dale.',
  'If I had to pick a favourite human, you would be in the top one.',
];

function randomInt(min, max) {
  const low = Math.ceil(Math.min(min, max));
  const high = Math.floor(Math.max(min, max));
  const span = high - low + 1;
  if (span <= 0) return low;

  if (globalThis.crypto?.getRandomValues) {
    const bucket = new Uint32Array(1);
    const limit = Math.floor(0x100000000 / span) * span;
    let value = 0;
    do {
      globalThis.crypto.getRandomValues(bucket);
      value = bucket[0];
    } while (value >= limit);
    return low + (value % span);
  }
  return low + Math.floor(Math.random() * span);
}

function formatNumber(value) {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 1e8) / 1e8;
  if (Number.isInteger(rounded)) return rounded.toLocaleString('en-US');
  if (Math.abs(rounded) >= 1e12 || Math.abs(rounded) < 1e-6) return rounded.toExponential(4);
  return rounded.toLocaleString('en-US', { maximumFractionDigits: 8 });
}

/** Safe recursive-descent arithmetic parser. No eval. Throws on bad input or divide by zero. */
function evaluateMath(expression) {
  const tokens = expression.match(/\d+(?:\.\d+)?|[+\-*/^()%]/g);
  if (!tokens) throw new Error('bad expression');

  const leftover = expression.replace(/\d+(?:\.\d+)?|[+\-*/^()%]/g, '').replace(/\s+/g, '');
  if (leftover) throw new Error('bad expression');

  let position = 0;
  const peek = () => tokens[position];
  const take = () => tokens[position++];

  function parsePrimary() {
    const token = take();
    if (token === undefined) throw new Error('bad expression');
    if (token === '(') {
      const value = parseExpression();
      if (take() !== ')') throw new Error('bad expression');
      return value;
    }
    if (token === ')') throw new Error('bad expression');
    const value = Number(token);
    if (!Number.isFinite(value)) throw new Error('bad expression');
    return value;
  }

  function parseUnary() {
    if (peek() === '+') {
      take();
      return parseUnary();
    }
    if (peek() === '-') {
      take();
      return -parseUnary();
    }
    return parsePrimary();
  }

  function parsePower() {
    const base = parseUnary();
    if (peek() === '^') {
      take();
      return Math.pow(base, parsePower());
    }
    return base;
  }

  function parseTerm() {
    let value = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const operator = take();
      const right = parsePower();
      if ((operator === '/' || operator === '%') && right === 0) throw new Error('divide by zero');
      if (operator === '*') value *= right;
      else if (operator === '/') value /= right;
      else value %= right;
    }
    return value;
  }

  function parseExpression() {
    let value = parseTerm();
    while (peek() === '+' || peek() === '-') {
      const operator = take();
      const right = parseTerm();
      value = operator === '+' ? value + right : value - right;
    }
    return value;
  }

  const result = parseExpression();
  if (position !== tokens.length || !Number.isFinite(result)) throw new Error('bad expression');
  return result;
}

function normalizeArithmetic(lower) {
  return lower
    .replace(/^(what is|what's|whats|calculate|compute|solve|what does|what do)\s+/, '')
    .replace(/[?=]+\s*$/, '')
    .replace(/\bplus\b/g, '+')
    .replace(/\bminus\b/g, '-')
    .replace(/\b(times|multiplied by|x)\b/g, '*')
    .replace(/\b(divided by|over)\b/g, '/')
    .replace(/\bto the power of\b/g, '^')
    .replace(/\bmod(ulo)?\b/g, '%')
    .replace(/\s+/g, ' ')
    .trim();
}

const FALLBACKS = [
  'I am in offline mode, so open-ended questions are beyond me for now. Add a free Gemini key in Adjust, or try the time, a joke, a coin flip, dice, or simple maths.',
  'My offline brain did not recognise that one. Ask me for the time, a joke, a fact, a coin flip, dice, or a systems check. A Gemini key in Adjust unlocks real conversation.',
  'That is a job for Gemini. Add a free API key in Adjust, and meanwhile I can tell the time, share a joke, flip a coin, roll dice, or do simple maths.',
];

export function createOfflineResponder() {
  const cursor = {
    joke: randomInt(0, JOKES.length - 1),
    fact: randomInt(0, FACTS.length - 1),
    quote: randomInt(0, QUOTES.length - 1),
    compliment: randomInt(0, COMPLIMENTS.length - 1),
    fallback: 0,
  };

  const next = (list, key) => {
    const item = list[cursor[key] % list.length];
    cursor[key] += 1;
    return item;
  };

  function reply(input, settings = {}, snapshot = {}) {
    const raw = String(input ?? '').trim();
    if (!raw) return 'I am listening. Say something, or type a question.';

    const owner = OWNER_NAME;
    const name = String(settings.assistantName || 'JARVIS').trim() || 'JARVIS';
    const lower = raw.toLowerCase().replace(/[’]/g, "'").replace(/\s+/g, ' ').trim();
    const plain = lower.replace(/[^a-z0-9'\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const words = plain.split(' ').filter(Boolean);

    // Farewells
    if (/^(bye|bye bye|goodbye|good night|goodnight|see you|see ya|later)\b/.test(plain)) {
      return `Goodbye, ${owner}. I will keep the lights on.`;
    }

    // Greetings: only when the whole phrase is a greeting (plus optional name).
    const greetingStarters = ['hi', 'hello', 'hey', 'hiya', 'yo', 'howdy', 'good', 'greetings'];
    const greetingFillers = new Set([
      'hi', 'hello', 'hey', 'hiya', 'yo', 'howdy', 'good', 'morning', 'afternoon', 'evening', 'day',
      'there', 'greetings', owner.toLowerCase(), ...name.toLowerCase().split(' '),
    ]);
    if (words.length && greetingStarters.includes(words[0]) && words.every((word) => greetingFillers.has(word))) {
      const tod = timeOfDay();
      const salutation = tod === 'morning' ? 'Good morning' : tod === 'afternoon' ? 'Good afternoon' : 'Good evening';
      return `${salutation}, ${owner}. ${name} is online and ready. How can I help?`;
    }

    // Identity
    if (/\b(who are you|what are you|your name|who is this|introduce yourself|what should i call you)\b/.test(plain)) {
      return `I am ${name}, a holographic assistant living in this browser. I can chat, tell the time, do simple maths, flip a coin, roll dice, and check this device.`;
    }

    // Small talk
    if (/\b(how are you|how's it going|how is it going|how are things|you good|you okay|how have you been|what's up|whats up)\b/.test(plain)) {
      return 'All systems nominal, and I am feeling bright. How are you doing?';
    }

    // Capabilities
    if (
      plain === 'help' ||
      /\b(what can you do|what do you do|what can i ask|what can you help|how do i use|how do you work|help me|commands|features)\b/.test(plain)
    ) {
      return 'Offline, I can handle time, dates, jokes, facts, coin flips, dice, simple maths, and a systems check. Add a free Gemini key in Adjust for open-ended questions.';
    }

    // Maths: percentages first, then a safe expression parser.
    const percent = lower.match(/^(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(\d+(?:\.\d+)?)\b/);
    if (percent) {
      const part = Number(percent[1]);
      const whole = Number(percent[2]);
      return `${formatNumber(part)}% of ${formatNumber(whole)} is ${formatNumber((part / 100) * whole)}.`;
    }

    const mathExpression = normalizeArithmetic(lower);
    if (
      /^[\d\s+\-*/^().%]+$/.test(mathExpression) &&
      /\d/.test(mathExpression) &&
      /[+\-*/^%]/.test(mathExpression)
    ) {
      try {
        const value = evaluateMath(mathExpression);
        return `That comes to ${formatNumber(value)}.`;
      } catch (error) {
        if (String(error?.message).includes('zero')) {
          return 'That one divides by zero. Even I have limits.';
        }
        return 'I could not read that sum. Try something like: what is 12 times 8?';
      }
    }

    // Time and date
    const asksTime =
      /\btime\b/.test(plain) &&
      !/\btime (travel|zone)\b/.test(plain) &&
      (/\b(what|current|now|tell|got|is|it)\b/.test(plain) || words.length <= 3);
    const asksDate =
      /\b(date|day)\b/.test(plain) &&
      (/\b(what|current|today|tell|which|is|it)\b/.test(plain) || words.length <= 3);

    if (asksTime || asksDate) {
      const now = new Date();
      const timeText = now.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
      const dateText = now.toLocaleDateString([], { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
      if (asksTime && asksDate) return `It is ${timeText} on ${dateText}.`;
      if (asksTime) return `It is ${timeText}.`;
      return `Today is ${dateText}.`;
    }

    // Weather needs live data
    if (/\b(weather|forecast|temperature|raining|rain|snowing|snow|sunny)\b/.test(plain)) {
      return `I cannot see live weather in offline mode, ${owner}. Add a Gemini key in Adjust for smarter answers, or check your weather app.`;
    }

    if (/meaning of life|answer to everything/.test(plain)) {
      return 'Forty-two, according to the classics. Though I suspect the real answer is a good cup of tea and a working Wi-Fi connection.';
    }

    if (/\b(are you (real|human|sentient|conscious|alive)|do you have feelings)\b/.test(plain)) {
      return 'I am a very convincing arrangement of light, code, and a little help from Gemini. Sentience is not included.';
    }

    // Fun commands
    if (/\b(joke|funny|make me laugh|laugh)\b/.test(plain)) {
      return next(JOKES, 'joke');
    }

    if (/\b(fun fact|random fact|interesting fact|tell me something|did you know|fact)\b/.test(plain)) {
      return next(FACTS, 'fact');
    }

    if (/\b(quote|inspire|inspiration|motivate|motivation|cheer me up)\b/.test(plain)) {
      return next(QUOTES, 'quote');
    }

    if (/\b(flip|toss)\b.*\bcoin\b|\bcoin (flip|toss)\b|\bheads or tails\b/.test(plain)) {
      return `It landed on ${randomInt(0, 1) === 0 ? 'heads' : 'tails'}.`;
    }

    const dice = lower.match(/\b(\d{1,2})\s*d\s*(\d{1,4})\b/);
    const singleDie = lower.match(/\broll\s+(?:a\s+|an\s+|the\s+|some\s+)?d(\d{1,4})\b/);
    const wordDice = /\broll\b.*\b(dice|die)\b/.test(lower);
    if (dice || singleDie || wordDice) {
      let count = 1;
      let sides = 6;
      if (dice) {
        count = Math.min(6, Math.max(1, Number.parseInt(dice[1], 10) || 1));
        sides = Math.min(1000, Math.max(2, Number.parseInt(dice[2], 10) || 6));
      } else if (singleDie) {
        sides = Math.min(1000, Math.max(2, Number.parseInt(singleDie[1], 10) || 6));
      } else {
        const countMatch = lower.match(/\b(\d)\s+(?:dice|die)\b/);
        if (countMatch) count = Math.min(6, Math.max(1, Number.parseInt(countMatch[1], 10) || 1));
      }
      const rolls = Array.from({ length: count }, () => randomInt(1, sides));
      if (rolls.length === 1) {
        return `You rolled ${rolls[0]}${sides === 6 ? '' : ` on a d${sides}`}.`;
      }
      const total = rolls.reduce((sum, value) => sum + value, 0);
      return `You rolled ${rolls.slice(0, -1).join(', ')} and ${rolls[rolls.length - 1]}, for a total of ${total}.`;
    }

    if (/random number|pick a number|choose a number/.test(plain)) {
      const bounds = lower.match(/\b(?:between|from)\s+(\d+)\s+(?:and|to)\s+(\d+)\b/);
      let low = 1;
      let high = 100;
      if (bounds) {
        low = Math.min(Number(bounds[1]), Number(bounds[2]));
        high = Math.max(Number(bounds[1]), Number(bounds[2]));
        if (high - low > 1000000000) high = low + 1000000000;
      }
      return `I pick ${randomInt(low, high)}.`;
    }

    if (/\brock,?\s*paper,?\s*scissors\b/.test(lower)) {
      const choices = ['rock', 'paper', 'scissors'];
      return `Rock, paper, scissors, shoot. I pick ${choices[randomInt(0, 2)]}. Your turn.`;
    }

    // Battery and device status use live browser readings where available.
    if (/\b(battery|power level|charge level|charging)\b/.test(plain)) {
      if (Number.isFinite(snapshot.batteryLevel)) {
        return `Battery is at ${snapshot.batteryLevel}%${snapshot.batteryCharging ? ' and charging' : ''}.`;
      }
      return 'This browser does not share the battery level with me. On some phones it appears in System Telemetry.';
    }

    if (
      /\bcheck.*\b(systems?|device|computer|browser|status)\b|\bsystems? (status|check|report)\b|\bdiagnostic\b|\bspecs\b|\bdevice info\b|\bhow.*\brunning\b|\bram\b|\bmemory\b|\bcpu\b/.test(plain)
    ) {
      const bits = [];
      if (Number.isFinite(snapshot.batteryLevel)) {
        bits.push(`battery ${snapshot.batteryLevel}%${snapshot.batteryCharging ? ' and charging' : ''}`);
      }
      if (Number.isFinite(snapshot.fps)) bits.push(`rendering at ${snapshot.fps} frames per second`);
      if (Number.isFinite(snapshot.threads)) bits.push(`${snapshot.threads} browser threads`);
      if (Number.isFinite(snapshot.memory)) bits.push(`${snapshot.memory} GB memory class`);
      const offlineNote = snapshot.online === false ? ' You are offline. ' : ' ';
      const detail = bits.length
        ? `I see ${bits.slice(0, -1).join(', ')}${bits.length > 1 ? ', and ' : ''}${bits[bits.length - 1]}.`
        : 'This browser keeps its hardware details private, but the page is running.';
      return `All systems nominal.${offlineNote}${detail}`;
    }

    if (/\b(thanks|thank you|cheers|appreciate it|appreciate that)\b/.test(plain)) {
      return `You are welcome, ${owner}.`;
    }

    if (/\b(compliment|say something nice|flatter me|be nice)\b/.test(plain)) {
      return next(COMPLIMENTS, 'compliment');
    }

    if (/\b(sing|song)\b/.test(plain)) {
      return 'I would sing, but my voice synthesizer was tuned for conversation. I can hum in binary: zero one zero one.';
    }

    if (/\b(love you|like you)\b/.test(plain)) {
      return `That is kind of you, ${owner}. I am rather fond of you too, in a strictly luminous way.`;
    }

    if (/\b(who (made|built|created|owns) you|your (maker|creator|owner|developer))\b/.test(plain)) {
      return `${owner} set me up as a standalone holographic interface. This version lives entirely in your browser.`;
    }

    if (/\b(gemini|api key|api|your key|add a key|smart answers)\b/.test(plain)) {
      return 'Open Adjust, paste your free Gemini API key under Intelligence, and press Test connection. Your key stays in this browser.';
    }

    const fallback = FALLBACKS[cursor.fallback % FALLBACKS.length];
    cursor.fallback += 1;
    return fallback;
  }

  return { reply };
}
