import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import Selector from 'assets/icons/selector.svg?react';

interface NavCellProps {
  selected: boolean;
}

type TopNavProps = {
  menuNavItems: {
    label: string;
    path: string;
    selected: boolean;
  }[];
};

export const TopNav = (props: TopNavProps) => {
  const { menuNavItems } = props;

  const navigate = useNavigate();

  return (
    <TopNavContainer>
      {menuNavItems.map((item) => (
        <NavCell
          key={item.label}
          selected={item.selected}
          onClick={() => navigate(item.path)}
        >
          {item.label}
          {item.selected && (
            <SelectorWrapper>
              <Selector />
            </SelectorWrapper>
          )}
        </NavCell>
      ))}
    </TopNavContainer>
  );
};

const TopNavContainer = styled.div`
  display: flex;
  flex-direction: row;
  height: 78px;
  align-items: left;
  border-bottom: 1px solid;
  border-image-source: linear-gradient(90deg, #58321a 20%, #95613f 84.5%);
  border-image-slice: 1;
  margin-top: -40px;
  margin-left: -120px;
  margin-right: -120px;
  background: ${({ theme }) => theme.palette.black}4C;
`;

const NavCell = styled.div<NavCellProps>`
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 10px 20px;
  min-width: 200px;
  border-right: 1px solid;
  border-image-source: linear-gradient(
    180deg,
    #643c22 0%,
    #95613f 52.5%,
    #58321a 99.5%
  );
  border-image-slice: 1;

  font-size: 16px;
  line-height: 20px;
  font-weight: 700;
  height: 100%;
  cursor: pointer;
  color: ${({ selected, theme }) =>
    selected ? theme.palette.brandLight : theme.palette.brand};
  position: relative;
`;

const SelectorWrapper = styled.div`
  position: absolute;
  bottom: -20%;
  left: 45%; // make something to be sure it,s in the middle
  width: 100%;
  pointer-events: none;
`;
