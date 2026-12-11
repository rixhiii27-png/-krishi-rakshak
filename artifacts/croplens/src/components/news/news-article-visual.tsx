import { useState } from 'react';
import {
  CloudRain,
  Cpu,
  FlaskConical,
  Globe,
  Landmark,
  Leaf,
  MapPin,
  Newspaper,
  Sprout,
  TrendingUp,
} from 'lucide-react';
import type { NewsCategoryId } from '@/lib/news-client';

interface NewsArticleVisualProps {
  imageUrl: string | null | undefined;
  title: string;
  category: NewsCategoryId | string;
  sourceName: string;
  variant?: 'lead' | 'card' | 'compact';
}

function getCategoryEditorialStyle(category: string) {
  switch (category) {
    case 'karnataka-agriculture':
      return {
        bg: 'from-[#EAF4EE] via-[#F4F9F5] to-[#E2EFE7]',
        iconColor: 'text-[#14532D]',
        label: 'Karnataka Agriculture',
        Icon: MapPin,
      };
    case 'mandi-markets':
      return {
        bg: 'from-[#F7F3E8] via-[#FCFBF6] to-[#EFE8D5]',
        iconColor: 'text-[#78350F]',
        label: 'Mandi & Markets',
        Icon: TrendingUp,
      };
    case 'government-policy':
      return {
        bg: 'from-[#EDF4F2] via-[#F7FAF9] to-[#E3EEEC]',
        iconColor: 'text-[#115E59]',
        label: 'Government & Policy',
        Icon: Landmark,
      };
    case 'weather-climate':
      return {
        bg: 'from-[#ECF4F8] via-[#F7FAFC] to-[#E1EEF5]',
        iconColor: 'text-[#0C4A6E]',
        label: 'Weather & Climate',
        Icon: CloudRain,
      };
    case 'agritech':
      return {
        bg: 'from-[#EEF1F7] via-[#F8F9FC] to-[#E5E9F3]',
        iconColor: 'text-[#1E3A8A]',
        label: 'Agricultural Technology',
        Icon: Cpu,
      };
    case 'research-innovation':
      return {
        bg: 'from-[#F1EFF6] via-[#F9F8FC] to-[#E8E4F2]',
        iconColor: 'text-[#4C1D95]',
        label: 'Research & Innovation',
        Icon: FlaskConical,
      };
    case 'international-agriculture':
      return {
        bg: 'from-[#EEF2F0] via-[#F8FAF9] to-[#E4EAE7]',
        iconColor: 'text-[#1F2937]',
        label: 'International Agriculture',
        Icon: Globe,
      };
    case 'horticulture-allied':
      return {
        bg: 'from-[#EFF5E9] via-[#F9FBF6] to-[#E4EFE0]',
        iconColor: 'text-[#365314]',
        label: 'Horticulture & Allied',
        Icon: Sprout,
      };
    case 'organic-sustainable':
      return {
        bg: 'from-[#EAF5ED] via-[#F6FBF7] to-[#DFF0E4]',
        iconColor: 'text-[#166534]',
        label: 'Organic & Sustainable',
        Icon: Leaf,
      };
    default:
      return {
        bg: 'from-[#EDF4EE] via-[#F8FAF8] to-[#E3EDE5]',
        iconColor: 'text-[#176B4D]',
        label: 'Indian Agriculture',
        Icon: Newspaper,
      };
  }
}

export function NewsArticleVisual({
  imageUrl,
  title,
  category,
  sourceName,
  variant = 'card',
}: NewsArticleVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const style = getCategoryEditorialStyle(category);
  const Icon = style.Icon;

  const aspectClass =
    variant === 'lead'
      ? 'w-full h-56 sm:h-72 lg:h-full min-h-[240px]'
      : variant === 'compact'
      ? 'w-24 h-20 sm:w-28 sm:h-22 shrink-0'
      : 'w-full h-44 sm:h-48';

  const hasValidImage = Boolean(imageUrl && !imgFailed && /^https?:\/\//i.test(imageUrl));

  if (hasValidImage) {
    return (
      <div className={`relative overflow-hidden bg-stone-100 ${aspectClass}`}>
        <img
          src={imageUrl!}
          alt={title}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
        />
      </div>
    );
  }

  // Professional neutral editorial placeholder when publisher provides no thumbnail (never AI-generated)
  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br ${style.bg} flex flex-col justify-between p-4 border-b border-stone-200/70 ${aspectClass}`}
      aria-hidden="true"
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`inline-flex items-center justify-center rounded-lg bg-white/85 border border-stone-200/80 ${variant === 'compact' ? 'w-8 h-8' : 'w-10 h-10'} ${style.iconColor}`}>
          <Icon className={variant === 'compact' ? 'w-4 h-4' : 'w-5 h-5'} />
        </span>
        {variant !== 'compact' && (
          <span className="text-[11px] font-medium tracking-wide text-stone-500 truncate max-w-[65%]">
            {sourceName}
          </span>
        )}
      </div>

      {variant !== 'compact' && (
        <div className="mt-auto pt-3">
          <div className={`text-xs font-semibold tracking-tight ${style.iconColor}`}>
            {style.label}
          </div>
          <div className="text-[11px] text-stone-500 mt-0.5">
            Verified publisher dispatch
          </div>
        </div>
      )}
    </div>
  );
}
