import { css } from 'styled-components';

import { ROOT_FONT_SIZE } from 'styles/GlobalStyle';

export const pixelsToRems = (pixels: number) => pixels / ROOT_FONT_SIZE;

export const buttonResets = css`
  appearance: none;
  border: none;
  cursor: pointer;
`;

interface BackgroundImageOptions {
  size?: 'contain' | 'cover' | 'auto' | string;
  position?: string;
  repeat?: string;
  color?: string;
}

export const backgroundImage = (
  imageUrl: string,
  options?: BackgroundImageOptions
) => css`
  background-image: url(${imageUrl});
  background-color: ${options?.color || 'transparent'};
  background-size: ${options?.size || 'contain'};
  background-position: ${options?.position || 'center center'};
  background-repeat: ${options?.repeat || 'no-repeat'};
`;
