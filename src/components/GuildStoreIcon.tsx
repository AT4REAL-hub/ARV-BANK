import {
  Crown,
  FilePlus2,
  Flame,
  Gem,
  Image,
  MapPinOff,
  Mic,
  Plane,
  PlaneTakeoff,
  Scale,
  ShieldPlus,
  Snowflake,
  Star,
  Tv,
  UserCog,
  VenetianMask,
} from 'lucide-react';
import type { GuildStoreIconKey } from '../data/guild-store';

export function GuildStoreIcon({
  iconKey,
  className = 'w-5 h-5',
}: {
  iconKey: GuildStoreIconKey;
  className?: string;
}) {
  switch (iconKey) {
    case 'PlaneTakeoff':
      return <PlaneTakeoff className={className} />;
    case 'Plane':
      return <Plane className={className} />;
    case 'UserCog':
      return <UserCog className={className} />;
    case 'Star':
      return <Star className={className} />;
    case 'Flame':
      return <Flame className={className} />;
    case 'Crown':
      return <Crown className={className} />;
    case 'VenetianMask':
      return <VenetianMask className={className} />;
    case 'Image':
      return <Image className={className} />;
    case 'Gem':
      return <Gem className={className} />;
    case 'Scale':
      return <Scale className={className} />;
    case 'MapPinOff':
      return <MapPinOff className={className} />;
    case 'Snowflake':
      return <Snowflake className={className} />;
    case 'FilePlus2':
      return <FilePlus2 className={className} />;
    case 'Tv':
      return <Tv className={className} />;
    case 'Mic':
      return <Mic className={className} />;
    case 'ShieldPlus':
      return <ShieldPlus className={className} />;
  }
}
