import styled from 'styled-components';

interface ImageProps {
  $fillContainer?: boolean;
  $objectPosition?: string;
}

const Image = styled.img<ImageProps>`
  ${(props) => props.width && `width: ${props.width}px;`}
  ${(props) => props.height && `height: ${props.height}px;`}

  ${(props) =>
    props.$objectPosition && `object-position: ${props.$objectPosition};`}

  ${(props) => props.$fillContainer && `width: 100%; height: 100%;`}
`;

export default Image;
