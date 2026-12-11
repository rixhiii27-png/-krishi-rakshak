import { useState } from 'react';
import {
  Wheat,
  Bean,
  Carrot,
  Apple,
  Flower2,
  Droplets,
  Factory,
  Trees,
  Flame,
  Leaf,
  Sprout,
  Package,
  Camera,
} from 'lucide-react';
import type { ProductCategory } from '@/lib/marketplace-firestore';

interface CropVisualProps {
  imageUrl?: string;
  imageCount?: number;
  name: string;
  category: ProductCategory | string;
  variant?: 'card' | 'detail' | 'thumb' | 'catalogue';
  className?: string;
}

function getCategoryVisualSpec(category: string) {
  const c = (category || '').toLowerCase();
  if (c.includes('cereal') || c.includes('millet') || c === 'grain') {
    return {
      Icon: Wheat,
      bg: 'bg-[#F5F3EC]',
      ring: 'border-[#E6DEC8]',
      iconColor: 'text-[#8A631D]',
      label: 'Cereals & Millets',
    };
  }
  if (c.includes('pulse') || c.includes('legume') || c === 'pulse') {
    return {
      Icon: Bean,
      bg: 'bg-[#F4F1EA]',
      ring: 'border-[#E2DAC7]',
      iconColor: 'text-[#7C4F28]',
      label: 'Pulses & Legumes',
    };
  }
  if (c.includes('vegetable')) {
    return {
      Icon: Carrot,
      bg: 'bg-[#F1F6F2]',
      ring: 'border-[#D4E6D9]',
      iconColor: 'text-[#176B4D]',
      label: 'Fresh Vegetables',
    };
  }
  if (c.includes('fruit')) {
    return {
      Icon: Apple,
      bg: 'bg-[#F7F3EE]',
      ring: 'border-[#EADAC8]',
      iconColor: 'text-[#A14D24]',
      label: 'Orchard Fruits',
    };
  }
  if (c.includes('flower')) {
    return {
      Icon: Flower2,
      bg: 'bg-[#F7F1F3]',
      ring: 'border-[#E9D7DE]',
      iconColor: 'text-[#963C5A]',
      label: 'Floriculture',
    };
  }
  if (c.includes('oilseed')) {
    return {
      Icon: Droplets,
      bg: 'bg-[#F5F4EB]',
      ring: 'border-[#E3DFC3]',
      iconColor: 'text-[#876E1A]',
      label: 'Oilseeds',
    };
  }
  if (c.includes('commercial')) {
    return {
      Icon: Factory,
      bg: 'bg-[#F1F4F5]',
      ring: 'border-[#D5E0E3]',
      iconColor: 'text-[#2D5866]',
      label: 'Commercial Crops',
    };
  }
  if (c.includes('plantation')) {
    return {
      Icon: Trees,
      bg: 'bg-[#EEF5F0]',
      ring: 'border-[#CBE0D2]',
      iconColor: 'text-[#145B40]',
      label: 'Plantation Crops',
    };
  }
  if (c.includes('spice')) {
    return {
      Icon: Flame,
      bg: 'bg-[#F8F2EE]',
      ring: 'border-[#EBD7CA]',
      iconColor: 'text-[#A0411E]',
      label: 'Indian Spices',
    };
  }
  if (c.includes('medicinal') || c.includes('aromatic')) {
    return {
      Icon: Leaf,
      bg: 'bg-[#EFF6F3]',
      ring: 'border-[#CEE3DA]',
      iconColor: 'text-[#186A54]',
      label: 'Medicinal & Aromatic',
    };
  }
  if (c.includes('seed') || c.includes('sapling')) {
    return {
      Icon: Sprout,
      bg: 'bg-[#F0F7F1]',
      ring: 'border-[#CFE4D3]',
      iconColor: 'text-[#1E7548]',
      label: 'Seeds & Seedlings',
    };
  }
  return {
    Icon: Package,
    bg: 'bg-[#F3F5F2]',
    ring: 'border-[#DCE4DC]',
    iconColor: 'text-[#3B5B4A]',
    label: 'Agri Products',
  };
}

/**
 * Displays authentic seller-uploaded product photographs cleanly.
 * When no real seller photograph is uploaded, displays a neutral botanical category icon surface
 * (never AI-generated product photos, never watermarked stock images, never broken frames).
 */
export function CropVisual({
  imageUrl,
  imageCount = 0,
  name,
  category,
  variant = 'card',
  className = '',
}: CropVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const spec = getCategoryVisualSpec(category);
  const Icon = spec.Icon;

  const hasValidRealPhoto = Boolean(imageUrl && imageUrl.trim().length > 0 && !imgFailed);

  if (hasValidRealPhoto) {
    return (
      <div className={`relative h-full w-full overflow-hidden bg-[#F2F5F2] ${className}`}>
        <img
          src={imageUrl}
          alt={name}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {variant === 'card' && imageCount > 1 && (
          <span className="absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md bg-[#14261E]/80 px-2 py-0.5 text-[11px] font-semibold text-white tabular-nums">
            <Camera className="h-3 w-3" />
            {imageCount}
          </span>
        )}
      </div>
    );
  }

  if (variant === 'thumb') {
    return (
      <div
        className={`flex h-full w-full items-center justify-center ${spec.bg} ${className}`}
        aria-label={spec.label}
      >
        <Icon className={`h-6 w-6 ${spec.iconColor}`} strokeWidth={1.75} />
      </div>
    );
  }

  if (variant === 'catalogue') {
    return (
      <div
        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${spec.bg} ${spec.ring} ${className}`}
        aria-hidden="true"
      >
        <Icon className={`h-5 w-5 ${spec.iconColor}`} strokeWidth={1.75} />
      </div>
    );
  }

  return (
    <div
      className={`flex h-full w-full flex-col items-center justify-center px-4 text-center ${spec.bg} ${className}`}
    >
      <div
        className={`flex h-14 w-14 items-center justify-center rounded-2xl border bg-white/85 shadow-2xs ${spec.ring}`}
      >
        <Icon className={`h-7 w-7 ${spec.iconColor}`} strokeWidth={1.75} />
      </div>
      <span className="mt-2.5 text-xs font-semibold tracking-wide text-[#2F483C]">
        {spec.label}
      </span>
      {variant === 'detail' && (
        <span className="mt-1 text-[11px] text-[#5E7469]">
          No seller photo uploaded for this lot
        </span>
      )}
    </div>
  );
}
