import React, { PropsWithChildren } from 'react';
import styled, { css } from 'styled-components';

import Tippy from '@tippyjs/react';
import { roundArrow, Placement } from 'tippy.js';
import 'tippy.js/animations/scale-subtle.css';
import 'tippy.js/dist/svg-arrow.css';

export interface TooltipProps {
  content: React.ReactNode;
  position?: Placement;
  trigger?: string;
  delay?: number;
  offset?: [number, number];
  animationDuration?: number;
  inline?: boolean;
}

const Tooltip = ({
  content,
  position,
  trigger,
  delay,
  offset,
  animationDuration,
  children,
  inline = false,
}: PropsWithChildren<TooltipProps>) => {
  return (
    <TippyStyled
      content={content}
      animation={'scale-subtle'}
      trigger={trigger}
      delay={delay}
      duration={animationDuration ? animationDuration : 250}
      offset={offset}
      arrow={roundArrow}
      placement={position}
    >
      <ChildrenWrapper inline={inline}>{children}</ChildrenWrapper>
    </TippyStyled>
  );
};

const tippyStyles = css`
  ${(props) => props.theme.typography.meta};
  background: ${({ theme }) => theme.palette.brand};
  padding: 0.5rem;
  svg {
    fill: ${({ theme }) => theme.palette.brand};
  }
`;

const TippyStyled = styled(Tippy)`
  ${tippyStyles}
`;

const ChildrenWrapper = styled.div<{ inline?: boolean }>`
  display: ${(props) => (props.inline ? 'inline-flex' : 'flex')};
  cursor: pointer;
`;

export default Tooltip;
