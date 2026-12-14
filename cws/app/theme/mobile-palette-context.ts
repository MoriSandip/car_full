import {createContext} from 'react';
import type {MobilePalette} from './mobile-theme';

export const MobilePaletteContext = createContext<MobilePalette | null>(null);
