import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';

interface NavCellProps {
  selected: boolean;
}

type MenuNavItem = {
  label: string;
  path: string;
  selected: boolean;
};

type TopNavProps = {
  menuNavItems: MenuNavItem[];
};

export const MobileTopNav = (props: TopNavProps) => {
  const { menuNavItems } = props;
  const navigate = useNavigate();

  return (
    <PageContainer>
      <TopNavContainer>
        {menuNavItems.map((item) => (
          <NavCellWrapper key={item.label}>
            <NavCell
              selected={item.selected}
              onClick={() => navigate(item.path)}
            >
              {item.label}
            </NavCell>
          </NavCellWrapper>
        ))}
      </TopNavContainer>
    </PageContainer>
  );
};

const PageContainer = styled.div`
  display: flex;
  border-top: 1px solid ${({ theme }) => theme.palette.brand};
  padding: 8px 8px 4px 8px;
  margin-top: -25px;
  margin-left: -20px;
  margin-right: -20px;
  position: relative;
  z-index: 1000;
`;

const TopNavContainer = styled.div`
  display: flex;
  flex-direction: row;
  gap: 10px;
  white-space: nowrap;
  overflow-x: auto;
  overflow-y: visible;
  -webkit-overflow-scrolling: touch;
  scrollbar-width: none;
  min-width: 100%;

  &::-webkit-scrollbar {
    display: none;
  }
`;

const NavCellWrapper = styled.div`
  min-width: 181px;
  display: flex;
  flex-direction: column;
`;

const NavCell = styled.div<NavCellProps>`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  padding: 16px 16px;
  min-width: 181px;
  border: 1px solid;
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
  cursor: pointer;
  color: ${({ selected, theme }) =>
    selected ? theme.palette.brandLight : theme.palette.brand};
`;
