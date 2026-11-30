import { Jimeng } from '@lobehub/icons';
import { Flexbox } from '@lobehub/ui';

export interface LogoProps {
  size?: number;
}

export default function Logo({ size = 64 }: LogoProps) {
  return (
    <Flexbox gap={16} horizontal align="center">
      <Jimeng.Color size={size} />
    </Flexbox>
  );
}
