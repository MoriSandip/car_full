<<<<<<< HEAD
export const mobileColors = {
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
};

export const mobileDarkColors = {
  primary: '#32C4A2',
  primaryDark: '#27A98C',
  primarySoft: '#183E35',
  secondary: '#EAF5F1',
  canvas: '#0E1715',
  surface: '#172421',
  surfaceMuted: '#1C2D29',
  ink: '#EAF5F1',
  muted: '#A5B8B2',
  border: '#30453F',
  borderStrong: '#3D574F',
  white: '#FFFFFF',
  gray: '#A5B8B2',
  paleBlue: '#183E35',
  danger: '#FF8A80',
  dangerSoft: '#3D2422',
  success: '#56D3A9',
  successSoft: '#19382F',
  warning: '#F6C85F',
  warningSoft: '#3D321D',
  info: '#7DB8F4',
  infoSoft: '#1B3045',
};

export const mobileSpacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
};

export const mobileRadius = {
  sm: 8,
  md: 10,
  lg: 12,
  xl: 12,
  pill: 999,
};

export const mobileTheme = {
  colors: mobileColors,
  darkColors: mobileDarkColors,
  spacing: mobileSpacing,
  radius: mobileRadius,
};
=======
import {useColorScheme} from 'react-native';

const light = {
  isDark: false,
  white: '#FFFFFF',
  ink: '#182331',
  muted: '#647384',
  border: '#E3E8EE',
  surface: '#FFFFFF',
  canvas: '#F5F7FA',
  primary: '#E96C2C',
  primaryDark: '#C6531D',
  danger: '#B42318',
  success: '#13795B',
  paleBlue: '#FFF0E8',
  skeleton: '#E8EDF2',
  skeletonHighlight: '#F8FAFC',
};

const dark = {
  isDark: true,
  white: '#171C24',
  ink: '#F2F4F7',
  muted: '#A8B1BE',
  border: '#303845',
  surface: '#202631',
  canvas: '#11161D',
  primary: '#F18448',
  primaryDark: '#FF9A63',
  danger: '#F97066',
  success: '#6CE9A6',
  paleBlue: '#39271F',
  skeleton: '#2A323E',
  skeletonHighlight: '#3A4553',
};

export type MobilePalette = typeof light;

export const useMobilePalette = (): MobilePalette =>
  useColorScheme() === 'dark' ? dark : light;

export const mobilePalette = light;
>>>>>>> 85c1ddb (new_Changes)
