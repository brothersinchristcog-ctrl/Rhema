import { ImageSourcePropType } from 'react-native';

export interface QuizCategoryInfo {
  id: string;
  name: string;
  group: 'Relationships & Life' | 'Spiritual & Emotional';
  imageUrl: string | ImageSourcePropType;
  teluguName?: string;
  totalLevels: number; // default 30
}

export function resolveQuizImageSource(
  img?: string | ImageSourcePropType | null
): ImageSourcePropType {
  if (!img) {
    return require('../../assets/quiz_family.jpg');
  }
  return typeof img === 'string' ? { uri: img } : img;
}

export const QUIZ_CATEGORIES: QuizCategoryInfo[] = [
  // Relationships & Life
  {
    id: 'Family',
    name: 'Family',
    group: 'Relationships & Life',
    imageUrl: require('../../assets/quiz_family.jpg'),
    teluguName: 'కుటుంబం',
    totalLevels: 30,
  },
  {
    id: 'Friends',
    name: 'Friends',
    group: 'Relationships & Life',
    imageUrl: require('../../assets/quiz_friends.jpg'),
    teluguName: 'స్నేహితులు',
    totalLevels: 30,
  },
  {
    id: 'Mother',
    name: 'Mother',
    group: 'Relationships & Life',
    imageUrl: require('../../assets/quiz_mother.jpg'),
    teluguName: 'తల్లి',
    totalLevels: 30,
  },
  {
    id: 'Father',
    name: 'Father',
    group: 'Relationships & Life',
    imageUrl: require('../../assets/quiz_father.jpg'),
    teluguName: 'తండ్రి',
    totalLevels: 30,
  },
  {
    id: 'Love',
    name: 'Love',
    group: 'Relationships & Life',
    imageUrl: require('../../assets/quiz_love.jpg'),
    teluguName: 'ప్రేమ (Agape)',
    totalLevels: 30,
  },
  {
    id: 'Care',
    name: 'Care',
    group: 'Relationships & Life',
    imageUrl: require('../../assets/quiz_care.jpg'),
    teluguName: 'ఆదరణ / శ్రద్ధ',
    totalLevels: 30,
  },

  // Spiritual & Emotional
  {
    id: 'Hope',
    name: 'Hope',
    group: 'Spiritual & Emotional',
    imageUrl: require('../../assets/quiz_hope.jpg'),
    teluguName: 'నిరీక్షణ',
    totalLevels: 30,
  },
  {
    id: 'Failure',
    name: 'Failure',
    group: 'Spiritual & Emotional',
    imageUrl: require('../../assets/quiz_failure.jpg'),
    teluguName: 'పునరుద్ధరణ / ఓటమి',
    totalLevels: 30,
  },
  {
    id: 'Fear',
    name: 'Fear',
    group: 'Spiritual & Emotional',
    imageUrl: require('../../assets/quiz_fear.jpg'),
    teluguName: 'భయం లేని విశ్వాసం',
    totalLevels: 30,
  },
  {
    id: 'Peace',
    name: 'Peace',
    group: 'Spiritual & Emotional',
    imageUrl: require('../../assets/quiz_peace.jpg'),
    teluguName: 'సమాధానం / శాంతి',
    totalLevels: 30,
  },
  {
    id: 'Life',
    name: 'Life',
    group: 'Spiritual & Emotional',
    imageUrl: require('../../assets/quiz_life.jpg'),
    teluguName: 'నిత్యజీవం',
    totalLevels: 30,
  },
  {
    id: 'Wisdom',
    name: 'Wisdom',
    group: 'Spiritual & Emotional',
    imageUrl: require('../../assets/quiz_wisdom.jpg'),
    teluguName: 'దైవ జ్ఞానం',
    totalLevels: 30,
  },
];
