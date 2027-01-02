import React, { PropsWithChildren } from 'react';
import styled, { css } from 'styled-components';

import Tippy from '@tippyjs/react';
import { roundArrow } from 'tippy.js';
import 'tippy.js/animations/scale-subtle.css';
import 'tippy.js/dist/svg-arrow.css';

export interface TooltipProps {
  content: React.ReactNode;
  inline?: boolean;
}

const Tooltip = ({
  content,
  children,
  inline = false,
}: PropsWithChildren<TooltipProps>) => {
  return (
    <TippyStyled
      content={content}
      animation={'scale-subtle'}
      duration={250}
      arrow={roundArrow}
    >
      <ChildrenWrapper $inline={inline}>{children}</ChildrenWrapper>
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

const ChildrenWrapper = styled.div<{ $inline?: boolean }>`
  display: ${(props) => (props.$inline ? 'inline-flex' : 'flex')};
  cursor: pointer;
`;

export default Tooltip;
