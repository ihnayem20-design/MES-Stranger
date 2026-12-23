import { motion } from 'framer-motion';

interface BrandLogoProps {
  variant?: 'icon' | 'lockup' | 'stacked';
  size?: 'sm' | 'md' | 'lg';
  animated?: boolean;
  className?: string;
}

const ICON_SIZES = {
  sm: 34,
  md: 42,
  lg: 60,
};

const EMBLEM_SRC = '/assets/mes-stranger-emblem.png';
const FULL_LOGO_SRC = '/assets/mes-stranger-full.png';

export function BrandLogo({
  variant = 'lockup',
  size = 'md',
  animated = false,
  className = '',
}: BrandLogoProps) {
  const px = ICON_SIZES[size];

  const emblemImg = (
    <motion.img
      src={EMBLEM_SRC}
      alt="MES Stranger"
      width={px}
      height={px}
      draggable={false}
      className="shrink-0 object-contain select-none"
      style={{
        width: px,
        height: px,
        filter: 'drop-shadow(0 0 8px color-mix(in srgb, var(--vk-primary) 35%, transparent))',
      }}
      animate={animated ? { scale: [1, 1.035, 1] } : undefined}
      transition={animated ? { duration: 4.5, repeat: Infinity, ease: 'easeInOut' } : undefined}
    />
  );

  if (variant === 'icon') {
    return (
      <span className={`inline-flex items-center justify-center shrink-0 ${className}`}>
        {emblemImg}
      </span>
    );
  }

  if (variant === 'stacked') {
    return (
      <motion.div
        className={`flex flex-col items-center ${className}`}
        animate={animated ? { y: [0, -3, 0] } : undefined}
        transition={animated ? { duration: 5, repeat: Infinity, ease: 'easeInOut' } : undefined}
      >
        <img
          src={FULL_LOGO_SRC}
          alt="MES Stranger — Every Stranger Has a Story."
          draggable={false}
          className={`w-auto object-contain select-none ${
            size === 'sm' ? 'h-16' : size === 'lg' ? 'h-28 sm:h-32' : 'h-20 sm:h-24'
          }`}
          style={{
            filter: 'drop-shadow(0 6px 20px color-mix(in srgb, var(--vk-primary) 26%, transparent))',
          }}
        />
      </motion.div>
    );
  }

  return (
    <span className={`inline-flex items-center gap-2.5 shrink-0 ${className}`}>
      {emblemImg}
      <span
        className={`font-display font-bold tracking-tight whitespace-nowrap shrink-0 leading-none ${
          size === 'sm' ? 'text-[16px]' : size === 'lg' ? 'text-2xl' : 'text-[19px]'
        }`}
      >
        <span className="text-[var(--vk-primary)]">MES</span>{' '}
        <span className="text-[var(--vk-text)]">Stranger</span>
      </span>
    </span>
  );
}
