import { type JSX, ReactNode, useCallback, useEffect } from 'react';
import styled from 'styled-components';
import { backgroundImage, buttonResets } from 'styles/mixins';
import hamburgerX from 'assets/icons/core-x-hamburger.svg';

interface MobileNavOverlayProps {
  children: ReactNode;
  slideIn: boolean;
  hidePanel: () => void;
}

export function MobileNavOverlay(props: MobileNavOverlayProps): JSX.Element {
  const { slideIn } = props;

  const startDismiss = useCallback(() => {
    setTimeout(props.hidePanel, SLIDE_MS);
  }, [props.hidePanel]);

  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        startDismiss();
      }
    },
    [startDismiss]
  );

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown, false);
    return () => {
      document.removeEventListener('keydown', handleKeyDown, false);
    };
  }, [handleKeyDown]);

  return (
    <>
      <WindowOverlay $slideIn={slideIn} onClick={startDismiss}>
        <ContentPanel $slideIn={slideIn} onClick={(e) => e.stopPropagation()}>
          <XIcon onClick={startDismiss} />
          <ContentPanelInner onClick={(e) => e.stopPropagation()}>
            {props.children}
          </ContentPanelInner>
        </ContentPanel>
      </WindowOverlay>
    </>
  );
}

const SLIDE_MS = 150;

const WindowOverlay = styled.div<{ $slideIn: boolean }>`
  z-index: 80;
  position: fixed;
  display: flex;
  height: 100%;
  top: 0;
  left: 0;
  background-color: ${(props) =>
    props.$slideIn ? 'rgba(0, 0, 0, 0.4)' : 'rgba(0, 0, 0, 0)'};
  transition: background-color ${SLIDE_MS}ms ease;
`;

const ContentPanel = styled.div<{
  $slideIn: boolean;
}>`
  z-index: 80;
  position: fixed;
  display: flex;
  overflow-y: auto;
  height: 100%;
  top: 0;
  right: 0;
  background-color: ${({ theme }) => theme.palette.black};
  transform: ${(props) =>
    props.$slideIn ? 'translateX(0%)' : `translateX(100%)`};
  transition: transform ${SLIDE_MS}ms ease;
  width: 100vw;
`;

const ContentPanelInner = styled.div`
  width: 100%;
`;

const XIcon = styled.button`
  ${backgroundImage(hamburgerX)}
  ${buttonResets}
  width: 1.25rem;
  height: 1.25rem;
  position: absolute;
  right: 2rem;
  top: 1.5rem;
  cursor: pointer;
`;
