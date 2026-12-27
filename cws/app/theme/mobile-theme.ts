import { useColorScheme } from 'react-native';
import { useContext } from 'react';
import { MobilePaletteContext } from './mobile-palette-context';

const lightColors = {
  isDark: false,
  primary: '#087F8C',
  primaryDark: '#075B66',
  primarySoft: '#E6F3F4',
  secondary: '#16333C',
  canvas: '#F3F7F9',
  surface: '#FFFFFF',
  surfaceMuted: '#F8FBFC',
  paleBlue: '#E6F3F4',
  ink: '#17313B',
  muted: '#647C84',
  border: '#DCE7EA',
  borderStrong: '#C6D9DE',
  white: '#FFFFFF',
  gray: '#647C84',
  danger: '#B42318',
  dangerSoft: '#FDECEA',
  success: '#13795B',
  successSoft: '#E8F5EE',
  warning: '#A15C07',
  warningSoft: '#FFF4DE',
  info: '#176B8A',
  infoSoft: '#E8F4F8',
  skeleton: '#E5EDF0',
  skeletonHighlight: '#F8FBFC',
};

const darkColors = {
  isDark: true,
  primary: '#55C6CF',
  primaryDark: '#39AEB8',
  primarySoft: '#123C43',
  secondary: '#EAF6F7',
  canvas: '#0E1B20',
  surface: '#15262C',
  surfaceMuted: '#1B3037',
  paleBlue: '#123C43',
  ink: '#EBF6F7',
  muted: '#A5BAC0',
  border: '#30474E',
  borderStrong: '#42616A',
  white: '#FFFFFF',
  gray: '#A5BAC0',
  danger: '#FF8A80',
  dangerSoft: '#3D2422',
  success: '#56D3A9',
  successSoft: '#19382F',
  warning: '#F6C85F',
  warningSoft: '#3D321D',
  info: '#7CC8E0',
  infoSoft: '#173641',
  skeleton: '#26383E',
  skeletonHighlight: '#354A51',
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
  md: 8,
  lg: 8,
  xl: 8,
  pill: 8,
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
