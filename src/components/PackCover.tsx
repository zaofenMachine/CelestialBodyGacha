import type { PackId } from '../types/celestial';

const images = import.meta.glob<string>('../assets/pack-covers/*.png', {
  eager: true, import: 'default', query: '?url',
});

export function PackCover({ packId, size, className, alt = '' }: {
  packId: PackId; size: 120 | 220; className: string; alt?: string;
}) {
  return <img src={images[`../assets/pack-covers/${packId}-${size}.png`]} width={size} height={size}
    className={className + ' object-cover select-none'} alt={alt} draggable={false} decoding="async" />;
}
