/** Icons copied exactly from https://drpmachine.infinityfreeapp.com (code points verified). */
export const NAV_ITEMS = [
  { key: 'overview', label: 'Overview', to: '/', icon: '\u25EB' }, // ◫
  { key: 'jobs', label: 'Jobs', to: '/jobs', icon: '\u25A4' }, // ▤
  { key: 'machines', label: 'Machines', to: '/machines', icon: '\u25A7' }, // ▧
  { key: 'admin', label: 'Admin', to: '/admin', icon: '\u2699' }, // ⚙
  { key: 'calculator', label: 'Calculator', to: '/calculator', icon: '\u25A6' }, // ▦
  { key: 'print-calculator', label: 'Print Calculator', to: '/print-calculator', icon: '\u25A6' }, // ▦
  { key: 'costing', label: 'Costing', to: '/costing', icon: '\u25A4' }, // ▤
  { key: 'stock', label: 'Stock inventory', to: '/stock', icon: '\u25A3' }, // ▣
];

export function isActivePath(pathname, to) {
  if (to === '/') return pathname === '/';
  return pathname === to || pathname.startsWith(`${to}/`);
}
