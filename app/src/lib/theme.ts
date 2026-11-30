import { useColorScheme } from 'react-native';

const palette = {
  green: '#01411C', // Pakistan green
  greenBright: '#0B8F4D',
  gold: '#E0A526',
};

export const light = {
  bg: '#F4F6F5',
  card: '#FFFFFF',
  text: '#0F1A14',
  textMuted: '#5C6B63',
  border: '#E1E6E3',
  primary: palette.greenBright,
  primaryDark: palette.green,
  primarySoft: '#E3F4EA',
  accent: palette.gold,
  accentSoft: '#FDF3DC',
  danger: '#C62828',
  dangerSoft: '#FDE7E7',
  chip: '#EEF2F0',
  overlay: 'rgba(0,0,0,0.45)',
};

export const dark: typeof light = {
  bg: '#0B110E',
  card: '#151D19',
  text: '#ECF2EE',
  textMuted: '#93A39A',
  border: '#24302A',
  primary: '#2BB673',
  primaryDark: '#0B8F4D',
  primarySoft: '#123222',
  accent: '#F0B83A',
  accentSoft: '#3A2F12',
  danger: '#EF5350',
  dangerSoft: '#3A1717',
  chip: '#1E2924',
  overlay: 'rgba(0,0,0,0.6)',
};

export type Theme = typeof light;

export function useTheme(): Theme {
  return useColorScheme() === 'dark' ? dark : light;
}

export const radius = { sm: 8, md: 12, lg: 18, pill: 999 };
export const space = (n: number) => n * 4;
