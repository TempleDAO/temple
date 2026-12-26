// import original module declarations
import 'styled-components';
import { FlattenSimpleInterpolation } from 'styled-components';

// and extend them!
declare module 'styled-components' {
  export interface DefaultTheme {
    palette: {
      black: string;
      brand: string;
      brandLight: string;
      brandDark: string;
      brandDarker: string;
      brand25: string;
      brand50: string;
      brand75: string;
      dark: string;
      dark75: string;
      gold: string;
      light: string;
      light75: string;
      light50: string;
      charts: string[];
      enclave: {
        chaos: string;
      };
      gradients: {
        dark: string;
        grey: string;
        greyVertical: string;
      };
    };
    metrics: {
      headerHeight: string;
      desktop: {
        maxWidth: string;
      };
      devices: {
        smallTablet: string;
        tablet: string;
        phone: string;
      };
    };
    typography: {
      fonts: {
        fontHeading: string;
        fontBody: string;
      };
      h4: FlattenSimpleInterpolation;
      meta: FlattenSimpleInterpolation;
    };
    transitions: {
      backgroundColor: string;
    };
    animations: {
      loading: FlattenSimpleInterpolation;
    };
    shadows: {
      base: string;
    };
    zIndexes: {
      top: number;
      max: number;
    };
  }
}
