export type BestieChapterId = 'ch1' | 'ch2' | 'ch3';

export interface BestieQuote {
  id: string;
  chapterId: BestieChapterId;
  text: string;
  noteTag: string;
}

export interface BestieChapter {
  id: BestieChapterId;
  numberLabel: string;
  title: string;
  coverDescription: string;
  coverGradient: string;
  accentText: string;
  quotes: BestieQuote[];
}

const TARGET_NOTES_PER_CHAPTER = 1000;

interface ChapterSeedConfig {
  chapterId: BestieChapterId;
  featured: Array<{ noteTag: string; text: string }>;
  tags: string[];
  openers: string[];
  middles: string[];
  closers: string[];
}

function buildChapterNotes(config: ChapterSeedConfig): BestieQuote[] {
  const notes: BestieQuote[] = config.featured.map((item, idx) => ({
    id: `${config.chapterId}-q${idx + 1}`,
    chapterId: config.chapterId,
    noteTag: item.noteTag,
    text: item.text,
  }));

  const seen = new Set(notes.map((n) => n.text));
  const totalCombos =
    config.openers.length * config.middles.length * config.closers.length;

  // Coprime stride ensures consecutive notes vary all three parts across the 1,000 entries
  let step = 0;
  while (notes.length < TARGET_NOTES_PER_CHAPTER && step < totalCombos * 2) {
    const perm = (step * 397 + 19) % totalCombos;
    const oIdx = Math.floor(perm / (config.middles.length * config.closers.length));
    const rem = perm % (config.middles.length * config.closers.length);
    const mIdx = Math.floor(rem / config.closers.length);
    const cIdx = rem % config.closers.length;

    const text = `${config.openers[oIdx]} ${config.middles[mIdx]} ${config.closers[cIdx]}`;
    if (!seen.has(text)) {
      seen.add(text);
      const num = notes.length + 1;
      notes.push({
        id: `${config.chapterId}-q${num}`,
        chapterId: config.chapterId,
        noteTag: config.tags[(num - 1) % config.tags.length],
        text,
      });
    }
    step += 1;
  }

  return notes;
}

const CHAPTER_1_NOTES = buildChapterNotes({
  chapterId: 'ch1',
  featured: [
    {
      noteTag: 'Unspoken Understanding',
      text: 'Sometimes we do not even need to say a word — one look across the room, and you already know what is on my mind.',
    },
    {
      noteTag: 'Checking In',
      text: 'Somewhere between "text me when you get home" and checking up on you every morning, you stopped being just my best friend.',
    },
    {
      noteTag: 'Inside Jokes',
      text: 'Nobody else understands our silly inside jokes, and honestly, I love that those little moments belong only to us.',
    },
    {
      noteTag: 'First Thought',
      text: 'You are the first person I look for in every crowded room, and the first name I want to message when good news happens.',
    },
    {
      noteTag: 'Soft Feelings',
      text: 'I used to tease you just to hear you laugh, until I realized making you smile had become the best part of my day.',
    },
    {
      noteTag: 'Safe Place',
      text: 'It began as an easy friendship, and gently grew into the warmest, safest place my heart has ever known.',
    },
  ],
  tags: [
    'Unspoken Understanding',
    'Checking In',
    'Inside Jokes',
    'Beyond Friends',
    'Quiet Spark',
    'Daily Care',
  ],
  openers: [
    'Even in a room full of loud voices,',
    'Without needing a single spoken word,',
    'Between our daily check-ins and playful teasing,',
    'Right in the middle of one of our silly inside jokes,',
    'Every time you ask if I made it home safely,',
    'Somewhere along our endless everyday chats,',
    'Whenever our eyes meet across a busy space,',
    'Without either of us noticing when it changed,',
    'Out of everyone I could possibly talk to first,',
    'From the easy comfort of simply being besties,',
  ],
  middles: [
    'you read the quiet truth on my face before I speak,',
    'my heart notices how gentle everything feels with you,',
    'ordinary friendship softly turns into deeper care,',
    'nobody else compares to the warmth you bring me,',
    'a tiny glance between us says more than paragraphs,',
    'making sure you are okay becomes my daily habit,',
    'your laughter feels like the brightest sound around,',
    'silence beside you feels warmer than any conversation,',
    'even small jokes feel special when shared with you,',
    'every little moment makes me care a bit more,',
  ],
  closers: [
    'and I realize you mean far more to me than just a friend.',
    'reminding me why you are always my favorite person.',
    'leaving my heart quietly grateful we found each other.',
    'turning simple days together into something unforgettable.',
    'showing me how natural it feels to want you close.',
    'making every little check-in feel like a quiet promise.',
    'proving nobody else understands me the way you do.',
    'and I would choose this closeness with you every single time.',
    'helping me see that my happiest place is right next to you.',
    'keeping a soft smile on my face long after we part.',
  ],
});

const CHAPTER_2_NOTES = buildChapterNotes({
  chapterId: 'ch2',
  featured: [
    {
      noteTag: 'Late Night Talks',
      text: 'Our late-night talks always begin with "just five minutes" and somehow last until the whole world falls asleep.',
    },
    {
      noteTag: 'Simple Days',
      text: 'Even ordinary hours — studying side by side or walking together slowly — turn into memories I want to keep forever.',
    },
    {
      noteTag: 'Healing Laughter',
      text: 'Whenever the day feels heavy, five minutes of your laughter has a quiet magic that makes everything feel lighter again.',
    },
    {
      noteTag: 'Little Details',
      text: 'Thank you for remembering the smallest things about me — my favorite snack, my quiet moods, and every little dream I once shared.',
    },
    {
      noteTag: 'Biggest Supporter',
      text: 'You never just listen to my goals; you cheer for my dreams even on the days I forget how to believe in myself.',
    },
    {
      noteTag: 'Favorite Walk',
      text: 'Walking right beside you with nowhere to rush has quietly become my favorite place in the world to be.',
    },
  ],
  tags: [
    'Late Night Talks',
    'Sweet Memories',
    'Small Details',
    'Walking Together',
    'Dream Supporter',
    'Shared Laughter',
  ],
  openers: [
    'Long past midnight while the whole street sleeps,',
    'Sitting side by side during quiet study hours,',
    'Walking home slowly beneath a soft evening sky,',
    'Whenever a tiring day tries to dim my mood,',
    'Because you remember the smallest details about me,',
    'Talking about life, snacks, and big future goals,',
    'Whenever you cheer for my dreams without doubt,',
    'Sharing headphones, silly stories, and warm laughter,',
    'Even on days when nothing special is planned,',
    'Whenever sadness tries to linger in my mind,',
  ],
  middles: [
    'five minutes with you turns into hours without notice,',
    'your kind humor lifts the weight right off my shoulders,',
    'just having you listen makes every worry feel smaller,',
    'every simple step beside you feels calm and bright,',
    'you notice my quiet moods before anyone else does,',
    'ordinary afternoons feel like chapters worth framing,',
    'your encouragement gives my tired heart fresh courage,',
    'the tiniest thoughtful gesture means the world to me,',
    'talking freely with you feels lighter than breathing,',
    'you turn quiet routines into memories I truly treasure,',
  ],
  closers: [
    'and those sweet moments stay glowing in my heart.',
    'making every simple day together feel completely golden.',
    'reminding me how lucky I am to walk this life beside you.',
    'leaving me smiling at my screen long past bedtime.',
    'proving that true care shows up in the smallest things.',
    'turning tired evenings into my favorite part of the week.',
    'helping me believe brighter days are always ahead of us.',
    'filling ordinary hours with warmth I never want to lose.',
    'making me look forward to every next talk we share.',
    'and I wouldn’t trade one quiet minute with you for anything.',
  ],
});

const CHAPTER_3_NOTES = buildChapterNotes({
  chapterId: 'ch3',
  featured: [
    {
      noteTag: 'Butterflies',
      text: 'Even after knowing you for so long, your smile still catches me off guard and gives me the softest butterflies.',
    },
    {
      noteTag: 'Making You Happy',
      text: 'My favorite kind of happiness is knowing that I am the reason behind the gentle smile on your face today.',
    },
    {
      noteTag: 'Missing You',
      text: 'The whole day feels slightly unfinished whenever you are not around — like my favorite song paused halfway through.',
    },
    {
      noteTag: 'Sweet & Real',
      text: 'I never knew caring for someone could feel so calm, so gentle, and so deeply real all at the same time.',
    },
    {
      noteTag: 'Future Dreams',
      text: 'Whenever I picture bright days ahead, you are not just a memory from the past — you are right beside me in all of them.',
    },
    {
      noteTag: 'Always',
      text: 'If I could keep one quiet wish forever, it would be making you laugh and walking hand in hand through every season to come.',
    },
  ],
  tags: [
    'Butterflies',
    'Missing You',
    'Soft Romance',
    'Making You Smile',
    'Future Dreams',
    'Gentle Heart',
  ],
  openers: [
    'Even after all the seasons we have already shared,',
    'Every single time your smile lights up the air,',
    'In the quiet hours when you are not right beside me,',
    'Whenever I imagine warm and peaceful days ahead,',
    'Just hearing the gentle tone of your voice,',
    'Even when we only talk for a brief moment,',
    'Looking at how kindly you care for everyone around you,',
    'Whenever I wish for your happiness before my own,',
    'In every soft daydream about tomorrow,',
    'No matter how busy or long the week becomes,',
  ],
  middles: [
    'my heart still feels the sweetest rush of butterflies,',
    'I catch myself missing you more than words admit,',
    'all I truly want is to keep your smile shining bright,',
    'my heart feels calm, steady, and completely at home,',
    'a quiet warmth settles gently inside my chest,',
    'I picture us laughing together for years to come,',
    'my favorite part of today is thinking about you,',
    'knowing you are happy brings peace to my whole soul,',
    'something soft and unmistakable blooms inside my heart,',
    'you feel like the sweetest chapter life has ever written,',
  ],
  closers: [
    'and I quietly dream of a bright future shared with you.',
    'hoping every tomorrow brings us even closer together.',
    'knowing I will always try my best to make you happy.',
    'and every quiet wish in my heart carries your name.',
    'reminding me how deeply sweet clean love can feel.',
    'wanting to protect your peace through every season ahead.',
    'wishing I could pause the moment every time you laugh.',
    'feeling grateful my heart found its gentlest home in you.',
    'counting the hours until I get to see you smile again.',
    'and walking beside you feels like the loveliest dream come true.',
  ],
});

export const BESTIE_BOOK_CHAPTERS: BestieChapter[] = [
  {
    id: 'ch1',
    numberLabel: 'Chapter 1',
    title: 'From Besties To Something More',
    coverDescription:
      'When two best friends quietly start caring a little deeper than just friends.',
    coverGradient: 'from-[#FBCFE8] via-[#F9A8D4] to-[#E879F9]',
    accentText: 'text-[#6B134C]',
    quotes: CHAPTER_1_NOTES,
  },
  {
    id: 'ch2',
    numberLabel: 'Chapter 2',
    title: 'Sweet Moments Together',
    coverDescription:
      'Late-night talks, shared laughs, quiet walks, and remembering every small detail.',
    coverGradient: 'from-[#F5D0FE] via-[#D8B4FE] to-[#A78BFA]',
    accentText: 'text-[#3B0F70]',
    quotes: CHAPTER_2_NOTES,
  },
  {
    id: 'ch3',
    numberLabel: 'Chapter 3',
    title: 'Romantic Moments',
    coverDescription:
      'Gentle butterflies, soft smiles, missing each other, and dreaming of tomorrow.',
    coverGradient: 'from-[#FDA4AF] via-[#F472B6] to-[#A855F7]',
    accentText: 'text-[#581147]',
    quotes: CHAPTER_3_NOTES,
  },
];
