import { ButtonHTMLAttributes, MouseEvent, useState } from 'react';
import styled, { css } from 'styled-components';

import Loader from '../Loader/Loader';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label?: string;
  isSmall?: boolean;
  isUppercase?: boolean;
  isActive?: boolean;
  // default takes fullwidth of parent
  autoWidth?: boolean;

  onClick?(e?: MouseEvent): Promise<void> | void;
}

/**
 * Primary UI component for user interaction
 */
export const Button = ({
  type = 'button',
  label,
  onClick,
  isSmall = false,
  isUppercase = false,
  isActive = false,
  autoWidth = false,
  children,
  ...props
}: ButtonProps) => {
  const [isLoading, setIsLoading] = useState(false);

  /**
   * Click handler which shows a spinner while the action is in progress.
   * If button is already in progress then callback is not called.
   */
  const onClickHandler = async (e: MouseEvent) => {
    if (isLoading) {
      return;
    }
    if (!onClick) {
      return;
    }

    setIsLoading(true);
    try {
      await onClick(e);
    } catch (err) {
      /* TODO: Handle JSON-RPC errors better */
      // @ts-ignore
      if (err.code === 4001) {
        console.info(`Cancelled by user`);
      } else {
        console.info(`Error: ${JSON.stringify(err, null, 2)}`);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const buttonContent = label || children;
  return (
    <ButtonStyled
      type={type}
      onClick={onClickHandler}
      $isSmall={isSmall}
      $isActive={isActive}
      $autoWidth={autoWidth}
      {...props}
    >
      {isLoading ? (
        <Loader iconSize={20} />
      ) : (
        <ButtonLabel $isUppercase={isUppercase}>{buttonContent}</ButtonLabel>
      )}
    </ButtonStyled>
  );
};

interface ButtonStyledProps {
  $isSmall?: boolean;
  $isActive?: boolean;
  $autoWidth?: boolean;
}

export const ButtonStyled = styled.button<ButtonStyledProps>`
  // common
  background-color: transparent;
  cursor: pointer;
  color: ${(props) => props.theme.palette.brand};
  border: 0.0625rem /* 1/16 */ solid currentColor;
  height: 4.75rem /* 76/16 */;
  ${(props) => props.theme.typography.h4};
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 0 1rem;
  transition:
    color 250ms linear,
    background-color 250ms linear;

  ${(props) =>
    !props.$autoWidth &&
    css`
      width: 100%;
    `}
  ${(props) =>
    props.$isSmall &&
    css`
      ${(props) => props.theme.typography.meta};
      height: 2.625rem /* 42/16 */;
    `}
  &:disabled {
    color: ${(props) => props.theme.palette.brand50};
    cursor: default;
  }

  ${(props) =>
    props.$isActive &&
    css`
      background-color: ${(props) => props.theme.palette.brand};
      color: ${(props) => props.theme.palette.light};
    `};

  &:hover:not(:disabled) {
    ${(props) =>
      !props.$isActive &&
      css`
        background-color: ${(props) => props.theme.palette.brand25};
      `};
  }
`;

export const ButtonLabel = styled.span<{ $isUppercase?: boolean }>`
  margin: 0;
  ${(props) =>
    props.$isUppercase &&
    css`
      text-transform: uppercase;
    `};
`;
