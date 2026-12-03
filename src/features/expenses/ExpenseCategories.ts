import { 
  Plane, Coffee, Home, Car, Ticket, ShoppingBag, Tag 
} from "lucide-react";

// TODO: [Refactored] Extracted CATEGORY_UI and getCategoryName to separate file to allow code splitting for Expenses.tsx

export const CATEGORY_UI: Record<string, { icon: any, color: string, hexColor: string, bgColor: string, darkBgColor: string, textColor: string }> = {
  Flight: { icon: Plane, color: 'bg-ns-blue', hexColor: '#3B6B9B', bgColor: 'bg-ns-blue/10', darkBgColor: 'dark:bg-ns-blue/15', textColor: 'text-ns-blue' },
  Food: { icon: Coffee, color: 'bg-ns-amber', hexColor: '#B57B45', bgColor: 'bg-ns-amber/10', darkBgColor: 'dark:bg-ns-amber/15', textColor: 'text-ns-amber' },
  Accommodation: { icon: Home, color: 'bg-ns-indigo', hexColor: '#626596', bgColor: 'bg-ns-indigo/10', darkBgColor: 'dark:bg-ns-indigo/15', textColor: 'text-ns-indigo' },
  Transport: { icon: Car, color: 'bg-ns-green', hexColor: '#4A7C64', bgColor: 'bg-ns-green/10', darkBgColor: 'dark:bg-ns-green/15', textColor: 'text-ns-green' },
  Tickets: { icon: Ticket, color: 'bg-ns-blue', hexColor: '#5E8397', bgColor: 'bg-ns-blue/10', darkBgColor: 'dark:bg-ns-blue/15', textColor: 'text-ns-blue' },
  Shopping: { icon: ShoppingBag, color: 'bg-ns-red', hexColor: '#B25052', bgColor: 'bg-ns-red/10', darkBgColor: 'dark:bg-ns-red/15', textColor: 'text-ns-red' },
  Other: { icon: Tag, color: 'bg-slate-400', hexColor: '#7C8694', bgColor: 'bg-slate-100', darkBgColor: 'dark:bg-white/[0.08]', textColor: 'text-slate-500' }
};

export const getCategoryName = (cat: string, t: (key: string) => string) => {
  switch(cat) {
      case 'Flight': return t('catFlight');
      case 'Food': return t('catFood');
      case 'Accommodation': return t('catAccom');
      case 'Transport': return t('catTransport');
      case 'Tickets': return t('catTickets');
      case 'Shopping': return t('catShopping');
      case 'Other': return t('catOther');
      default: return cat;
  }
};
