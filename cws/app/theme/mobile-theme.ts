import { useColorScheme } from 'react-native';
import { useContext } from 'react';
import { MobilePaletteContext } from './mobile-palette-context';

const lightColors = {
  isDark: false,
  primary: '#087F68',
  primaryDark: '#075F51',
  primarySoft: '#EDF6F1',
  secondary: '#18312E',
  canvas: '#F2F6F3',
  surface: '#FFFFFF',
  surfaceMuted: '#FAFCFB',
  paleBlue: '#EDF6F1',
  ink: '#18312E',
  muted: '#71817B',
  border: '#DDE7E3',
  borderStrong: '#CFE0D7',
  white: '#FFFFFF',
  gray: '#71817B',
  danger: '#B42318',
  dangerSoft: '#FDECEA',
  success: '#13795B',
  successSoft: '#E8F5EE',
  warning: '#A15C07',
  warningSoft: '#FFF4DE',
  info: '#2563A9',
  infoSoft: '#EAF3FC',
  skeleton: '#E8EDF2',
  skeletonHighlight: '#F8FAFC',
};

const darkColors = {
  isDark: true,
  primary: '#32C4A2',
  primaryDark: '#27A98C',
  primarySoft: '#183E35',
  secondary: '#EAF5F1',
  canvas: '#0E1715',
  surface: '#172421',
  surfaceMuted: '#1C2D29',
  paleBlue: '#183E35',
  ink: '#EAF5F1',
  muted: '#A5B8B2',
  border: '#30453F',
  borderStrong: '#3D574F',
  white: '#FFFFFF',
  gray: '#A5B8B2',
  danger: '#FF8A80',
  dangerSoft: '#3D2422',
  success: '#56D3A9',
  successSoft: '#19382F',
  warning: '#F6C85F',
  warningSoft: '#3D321D',
  info: '#7DB8F4',
  infoSoft: '#1B3045',
  skeleton: '#2A323E',
  skeletonHighlight: '#3A4553',
};

export type MobilePalette = typeof lightColors;

export const mobileColors = lightColors;
export const mobileDarkColors = darkColors;
export const mobilePalette = lightColors;
export const mobileSpacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};
export const mobileRadius = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 1000,
};
export const mobileTypography = {
  caption: 10,
  body: 14,
  bodyEmphasis: 16,
  title: 18,
  heading: 20,
  display: 24,
  hero: 32,
};
export const mobileTheme = {
  colors: mobileColors,
  darkColors: mobileDarkColors,
  spacing: mobileSpacing,
  radius: mobileRadius,
  typography: mobileTypography,
};

export const useMobilePalette = (): MobilePalette => {
  const override = useContext(MobilePaletteContext);
  const colorScheme = useColorScheme();
  return override ?? (colorScheme === 'dark' ? darkColors : lightColors);
};
