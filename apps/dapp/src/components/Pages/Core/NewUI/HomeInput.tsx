import React, { InputHTMLAttributes, KeyboardEvent } from 'react';
import styled, { css } from 'styled-components';
import { theme } from 'styles/theme';

interface SizeProps {
  small?: boolean;
  width?: number | string | undefined;
}

export interface CryptoValue {
  value: string;
}

export interface InputProps
  extends SizeProps,
    InputHTMLAttributes<HTMLInputElement> {
  // extra information for the input
  hint?: string;
  crypto?: CryptoValue;
  // set our own type=number since we need type to be string
  // for proper display and input masking
  isNumber?: boolean;

  // Callback for input value change
  handleChange?(value: number | string): void;

  onHintClick?(): void;
}

/**
 * Primary UI component for user interaction
 */
export const Input = ({
  handleChange,
  onHintClick,
  hint,
  crypto,
  isNumber,
  type,
  value,
  disabled,
  ...props
}: InputProps) => {
  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!handleChange) return;
    const val = event.target.value;
    if (isNumber) {
      // if starting with a period, prepend 0
      if (val.charAt(0) === '.') {
        handleChange('0' + val);
        return;
      }
      // don't allow multiple periods
      if (val.indexOf('.') != val.lastIndexOf('.')) {
        event.preventDefault();
        return;
      }
    }
    handleChange(val);
  };

  // using onKeyPress instead of onChange,
  // otherwise cursor jumps around when editing in the middle
  const numbersOnly = (event: KeyboardEvent<HTMLInputElement>) => {
    if (!/\.|\d/.test(event.key)) {
      event.preventDefault();
    }
  };

  return (
    <InputWrapper isDisabled={disabled} width={props.width}>
      <InputTokenWrapper>
        {crypto && <Ticker>{crypto.value}</Ticker>}
        {hint && (
          <InputHint
            hasAction={!!onHintClick}
            onClick={() => {
              if (onHintClick) onHintClick();
            }}
          >
            {hint}
          </InputHint>
        )}
      </InputTokenWrapper>
      <InputStyled
        onChange={handleInputChange}
        onKeyPress={isNumber ? numbersOnly : undefined}
        type={type}
        value={value}
        disabled={disabled}
        {...props}
      />
    </InputWrapper>
  );
};

interface InputWrapperProps extends SizeProps {
  isDisabled?: boolean;
}

export const InputWrapper = styled.div<InputWrapperProps>`
  display: flex;
  position: relative;
  margin-bottom: 0.2rem;
  background-color: ${(props) => props.theme.palette.dark};
  height: ${({ small }) => (small ? '3rem' : '4.5rem')};

  border: 0.0625rem /* 2/16 */ solid ${(props) => props.theme.palette.brand};
  width: ${({ width }) => width || '90%'};
  border-radius: 10px;
  padding: 0.75rem;

  ${(props) =>
    props.isDisabled &&
    css`
      background-color: ${(props) => props.theme.palette.brand25};
    `}
`;

const InputTokenWrapper = styled.div`
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: space-between;
  p {
    font-size: 1.25rem;
    margin-top: 0.55rem;
    margin-bottom: -0.11rem;
  }
`;

interface InputHintProps {
  hasAction: boolean;
}

export const InputHint = styled.small<InputHintProps>`
  color: ${theme.palette.brand};
  font-size: 0.65rem;
  text-align: center;
  text-transform: uppercase;
  width: max-content;
  margin-top: 0.15rem;

  ${(props) =>
    props.hasAction &&
    css`
      border-radius: 0.25em;
      cursor: pointer;
    `}
`;

export const InputStyled = styled.input`
  ${theme.typography.fonts.fontHeading};
  color: ${theme.palette.brand};
  background-color: transparent;
  font-size: 1.5rem;
  border: none;
  outline: none;
  width: 100%;
  text-align: right;
  padding-left: 0.5rem;

  // remove input number controls ^ v
  &[type='number']::-webkit-inner-spin-button,
  &[type='number']::-webkit-outer-spin-button {
    appearance: none;
    margin: 0;
  }

  appearance: textfield;
`;

const Ticker = styled.p`
  text-wrap: nowrap;
  margin: 0;
  color: ${theme.palette.brandLight};
  font-weight: bold;
`;
