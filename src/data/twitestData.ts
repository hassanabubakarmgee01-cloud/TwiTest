export const CHARACTER_ASSETS = {
  boyAvatar: '/src/assets/images/twitest_boy_avatar_1795762857019.jpg',
  girlAvatar: '/src/assets/images/twitest_girl_avatar_1795762857021.jpg',
  boyWinScene: '/src/assets/images/twitest_boy_win_scene_1795762857554.jpg',
  girlWinScene: '/src/assets/images/twitest_girl_win_scene_1795762858382.jpg',
};

export interface QuizTest {
  id: 'who-is-more' | 'twin-quiz' | 'bestie-test' | 'crush-test';
  title: string;
  subtitle: string;
  questions: string[];
}

export const QUIZ_TESTS: QuizTest[] = [
  {
    id: 'who-is-more',
    title: 'Who Is More?',
    subtitle: 'Fun compare quiz',
    questions: [
      'Who is more adventurous?',
      'Who talks the most during movies?',
      'Who stays calm in a tricky puzzle?',
      'Who spends more time editing their photos?',
      'Who brings the best energy to game night?',
    ],
  },
  {
    id: 'twin-quiz',
    title: 'Twin Quiz',
    subtitle: 'Test your twin knowledge',
    questions: [
      'Who is more funny?',
      'Who remembers every inside joke?',
      'Who takes better photos for the group chat?',
      'Who always arrives first to plans?',
      'Who picks the best weekend snacks?',
    ],
  },
  {
    id: 'bestie-test',
    title: 'Bestie Test',
    subtitle: 'Notes & quote book',
    questions: [],
  },
  {
    id: 'crush-test',
    title: 'Crush Test',
    subtitle: 'Your crush compatibility',
    questions: [
      'Who is more likely to start a dance break?',
      'Who sends the best morning playlist?',
      'Who makes everyone laugh on a rainy day?',
      'Who plans the most fun surprise outing?',
      'Who wins at arcade games every time?',
    ],
  },
];

export interface GalleryItem {
  id: string;
  title: string;
  category: string;
  url: string;
}

export const PHONE_GALLERY_PHOTOS: GalleryItem[] = [
  {
    id: 'portrait',
    title: 'Window Light Portrait',
    category: 'Portrait',
    url: '/src/assets/images/sample_editorial_portrait_1795762182062.jpg',
  },
  {
    id: 'alpine',
    title: 'Alpine Dawn Ridge',
    category: 'Landscape',
    url: '/src/assets/images/sample_alpine_landscape_1795762182310.jpg',
  },
  {
    id: 'twilight',
    title: 'Twilight Street',
    category: 'City',
    url: '/src/assets/images/sample_urban_twilight_1795762182229.jpg',
  },
  {
    id: 'still-life',
    title: 'Studio Botanicals',
    category: 'Still Life',
    url: '/src/assets/images/sample_still_life_1795762182927.jpg',
  },
  {
    id: 'boy-card',
    title: 'Option A Portrait',
    category: 'Cartoon',
    url: CHARACTER_ASSETS.boyAvatar,
  },
  {
    id: 'girl-card',
    title: 'Option B Portrait',
    category: 'Cartoon',
    url: CHARACTER_ASSETS.girlAvatar,
  },
];
