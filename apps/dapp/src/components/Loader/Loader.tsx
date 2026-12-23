import styled from 'styled-components';
import sunImage from 'assets/images/sun-art-new.svg';
import Image from 'components/Image/Image';

interface LoaderProps {
  iconSize?: 20 | 24 | 32 | 48 | 72;
}

const Loader = ({ iconSize = 32 }: LoaderProps) => {
  return (
    <LoaderStyled
      src={sunImage}
      // no alt text: it would show, spinning, until the SVG loads. The
      // label still names it for screen readers.
      alt=""
      role="img"
      aria-label="Loading"
      width={iconSize}
      height={iconSize}
    />
  );
};

const LoaderStyled = styled(Image)`
  animation: ${(props) => props.theme.animations.loading};
`;

export default Loader;
