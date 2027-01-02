import { darkTheme, type Theme } from '@rainbow-me/rainbowkit';
import { theme } from 'styles/theme';

const { palette } = theme;

const stock = darkTheme({
  accentColor: palette.brandDark,
  accentColorForeground: palette.light,
  borderRadius: 'medium',
  overlayBlur: 'small',
});

export const rainbowKitTheme = {
  ...stock,
  colors: {
    ...stock.colors,
    closeButton: palette.brandLight,
    closeButtonBackground: palette.brandDarker,
    generalBorder: palette.brand25,
    generalBorderDim: palette.brand25,
    menuItemBackground: palette.brandDarker,
    modalBackground: palette.dark,
    modalBorder: palette.brandDark,
    modalTextSecondary: palette.brandLight,
  },
  fonts: { body: 'Caviar Dreams, sans-serif' },
} satisfies Theme;
