import type { FC } from 'react';
import styled, { keyframes } from 'styled-components';
import { Loading } from 'utils/loading-value';

type LoadingTextProps = {
  value: Loading<string>;
};

export const LoadingText: FC<LoadingTextProps> = (props) => {
  if (props.value.state === 'loading') {
    return <LoadingPlaceholder>——</LoadingPlaceholder>;
  }
  return <span>{props.value.value}</span>;
};

const loadingAnimation = keyframes`
  0% { opacity: 1.0; }
  50% { opacity: 0.2; }
  100% { opacity: 1.0; }
 `;

const LoadingPlaceholder = styled.span`
  animation-name: ${loadingAnimation};
  animation-duration: 1s;
  animation-iteration-count: infinite;
`;
