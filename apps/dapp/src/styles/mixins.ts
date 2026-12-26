import { css } from 'styled-components';

export const buttonResets = css`
  appearance: none;
  border: none;
  cursor: pointer;
`;

export const backgroundImage = (imageUrl: string) => css`
  background-image: url(${imageUrl});
  background-color: transparent;
  background-size: contain;
  background-position: center center;
  background-repeat: no-repeat;
`;
