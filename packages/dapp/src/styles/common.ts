import styled from 'styled-components';
import { backgroundImage, buttonResets } from 'styles/mixins';
import arrowUpIcon from 'assets/icons/arrow-icon-up.svg';
import filterIcon from 'assets/icons/filter-icon.svg';

export const UnstyledList = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
`;

export const FilterButton = styled.button`
  ${buttonResets}

  ${backgroundImage(filterIcon)}

  width: 1rem;
  height: 1rem;
`;

export const ArrowButtonUpDown = styled.button<{ $clicked?: boolean }>`
  ${buttonResets}

  ${backgroundImage(arrowUpIcon)}

  transform: ${({ $clicked }) => $clicked && 'rotate(180deg)'};
  transition: all 150ms;
  width: 1rem;
  height: 1rem;
`;
