import React from 'react';
import { LOGO_IMAGE_PATH } from '../../data/scoutData';

interface ShiningAmbalanLogoProps {
  className?: string;
  imgClassName?: string;
  alt?: string;
  onClick?: () => void;
}

/**
 * Logo Ambalan dengan tampilan asli tanpa efek kilap atau pantulan.
 */
export const ShiningAmbalanLogo: React.FC<ShiningAmbalanLogoProps> = ({
  className = 'w-9 h-9',
  imgClassName = 'w-full h-full object-contain',
  alt = 'Logo Ambalan La Surullah Petta Lopo',
  onClick
}) => {
  return (
    <div
      className={`relative flex items-center justify-center shrink-0 ${onClick ? 'cursor-pointer active:scale-95 transition-transform' : ''} ${className}`}
      onClick={onClick}
    >
      <img
        src={LOGO_IMAGE_PATH}
        alt={alt}
        className={imgClassName}
      />
    </div>
  );
};
