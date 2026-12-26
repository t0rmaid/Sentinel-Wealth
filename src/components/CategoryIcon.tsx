import React from 'react';
import {
  Briefcase,
  Car,
  Coffee,
  Fuel,
  Gift,
  HeartPulse,
  Home,
  Laptop,
  Music,
  Receipt,
  Scale,
  Shirt,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Tag,
  Ticket,
  Users,
  Utensils,
  Wallet,
  Wifi,
  Zap,
} from 'lucide-react';

export const CATEGORY_ICONS: Record<string, { label: string; component: React.FC<{ size?: number; strokeWidth?: number }> }> = {
  'shopping-cart': { label: 'Spesa', component: ShoppingCart },
  utensils: { label: 'Pasti', component: Utensils },
  coffee: { label: 'Bar/Caffè', component: Coffee },
  briefcase: { label: 'Lavoro', component: Briefcase },
  shirt: { label: 'Abbigliamento', component: Shirt },
  gift: { label: 'Regali', component: Gift },
  users: { label: 'Conviviale', component: Users },
  ticket: { label: 'Tempo libero', component: Ticket },
  'shopping-bag': { label: 'Personali', component: ShoppingBag },
  sparkles: { label: 'Varie', component: Sparkles },
  home: { label: 'Casa', component: Home },
  zap: { label: 'Utenze', component: Zap },
  wifi: { label: 'Internet', component: Wifi },
  car: { label: 'Auto', component: Car },
  fuel: { label: 'Carburante', component: Fuel },
  music: { label: 'Abbonamenti', component: Music },
  'heart-pulse': { label: 'Salute', component: HeartPulse },
  wallet: { label: 'Stipendio', component: Wallet },
  receipt: { label: 'Rimborso', component: Receipt },
  scale: { label: 'Rettifica', component: Scale },
  laptop: { label: 'Tech', component: Laptop },
  tag: { label: 'Generico', component: Tag },
};

export const CATEGORY_ICON_KEYS = Object.keys(CATEGORY_ICONS);

export const CategoryIcon: React.FC<{ name?: string; size?: number; strokeWidth?: number }> = ({
  name,
  size = 14,
  strokeWidth = 1.5,
}) => {
  const entry = name ? CATEGORY_ICONS[name] : undefined;
  const Icon = entry ? entry.component : Tag;
  return <Icon size={size} strokeWidth={strokeWidth} />;
};
