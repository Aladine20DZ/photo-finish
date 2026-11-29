/**
 * LeagueSidebar — القائمة الجانبية الرسمية لحساب الرابطة (المرحلة 2 — Application Shell)
 * ─────────────────────────────────────────────────────────────────────────────────────
 * تنظيم MASTER PROMPT (القسم الرابع B): القائمة مرتبة حسب سير العمل الفعلي
 * (العمليات ← السجلات ← المخرجات ← النظام) لا حسب سهولة البرمجة.
 *
 * كل عنصر موصول بوحدة حقيقية عاملة — لا أزرار شكلية. الوحدات الجديدة
 * (التسجيلات، التعيينات المستقلة، ميدان التحكيم، النتائج الموحدة، المستخدمون)
 * تُضاف إلى مجموعاتها هنا مع تنفيذها في المراحل 4-8.
 */

import React from 'react';
import {
  Trophy,
  CalendarDays,
  CheckSquare,
  Flame,
  Building2,
  Award,
  Printer,
  Shield,
  Archive,
  type LucideIcon,
} from 'lucide-react';
import type { LeagueSubTab } from './LeagueExecutiveSuite';

export interface SidebarItem {
  id: LeagueSubTab;
  label: string;
  icon: LucideIcon;
  badge?: string;
  description?: string;
}

export interface SidebarGroup {
  title: string;
  items: SidebarItem[];
}

/** البنية الرسمية المعتمدة — المجموعات الأربع لسير عمل الرابطة */
export const LEAGUE_SIDEBAR_GROUPS: SidebarGroup[] = [
  {
    title: 'العمليات',
    items: [
      { id: 'overview', label: 'لوحة القيادة', icon: Trophy, description: 'نظرة شاملة على النشاط' },
      { id: 'events', label: 'المنافسات والتظاهرات', icon: CalendarDays, description: 'البرنامج السنوي والتظاهرات' },
      { id: 'planning', label: 'مخطط المنافسة', icon: CheckSquare, description: 'التخصصات والبرنامج والتوقيت' },
      { id: 'competitions-bureau', label: 'مكتب المنافسات', icon: Flame, description: 'أوراق التحكيم والنتائج' },
    ],
  },
  {
    title: 'السجلات',
    items: [
      { id: 'clubs_athletes', label: 'الأندية والعداؤون', icon: Building2, description: 'قواعد بيانات النوادي والرياضيين' },
      { id: 'judges', label: 'الحكام والتعيينات', icon: Award, description: 'الطاقم التحكيمي والمهام' },
    ],
  },
  {
    title: 'المخرجات',
    items: [
      { id: 'reports', label: 'المحاضر والتقارير', icon: Printer, description: 'الوثائق الرسمية والتصدير' },
    ],
  },
  {
    title: 'النظام',
    items: [
      { id: 'identity', label: 'الإعدادات والهوية والأرشيف', icon: Shield, description: 'الإعدادات المركزية والأرشفة' },
      { id: 'recycle_bin', label: 'سلة المحذوفات', icon: Archive, description: 'الاستعادة الآمنة للسجلات' },
    ],
  },
];

interface LeagueSidebarProps {
  activeTab: LeagueSubTab;
  onTabChange: (tab: LeagueSubTab) => void;
  /** شارات حية تُمرر من الحاوية (عدد المنافسات، سلة المحذوفات…) */
  badges?: Partial<Record<LeagueSubTab, string>>;
  className?: string;
}

/** القائمة الجانبية العمودية — تظهر من lg وأعلى (الميدان RTL أولاً) */
export const LeagueSidebar: React.FC<LeagueSidebarProps> = ({
  activeTab,
  onTabChange,
  badges,
  className = '',
}) => {
  return (
    <aside
      className={`w-60 shrink-0 self-start sticky top-6 ${className}`}
      aria-label="قائمة إدارة الرابطة"
    >
      <nav className="bg-[var(--surface,#FFFFFF)] dark:bg-[var(--surface,#131E30)] border border-[var(--border,#E3E8EF)] dark:border-[var(--border,#263650)] rounded-2xl p-2.5 shadow-sm space-y-3">
        {LEAGUE_SIDEBAR_GROUPS.map(group => (
          <div key={group.title}>
            <p className="px-2.5 pt-1 pb-1.5 text-[10px] font-black tracking-wider uppercase text-[var(--ink-3,#718096)]">
              {group.title}
            </p>
            <div className="space-y-0.5">
              {group.items.map(item => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                const badge = badges?.[item.id];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onTabChange(item.id)}
                    title={item.description}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-right transition cursor-pointer group ${
                      isActive
                        ? 'bg-[var(--block,#101D35)] text-white shadow-sm'
                        : 'hover:bg-[var(--surface-2,#EDF1F7)] dark:hover:bg-[var(--surface-2,#1A2940)] text-[var(--ink-2,#3E4C63)] dark:text-[var(--ink-2,#B7C3D6)]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive
                          ? 'text-white'
                          : 'text-[var(--ink-3,#718096)] group-hover:text-[var(--accent,#F28C28)]'
                      }`}
                    />
                    <span className="flex-1 min-w-0">
                      <span className={`block text-xs font-bold truncate ${isActive ? 'text-white' : ''}`}>
                        {item.label}
                      </span>
                      {item.description && !isActive && (
                        <span className="block text-[9px] text-[var(--ink-3,#718096)] truncate">
                          {item.description}
                        </span>
                      )}
                    </span>
                    {badge && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[9px] font-mono shrink-0 ${
                          isActive
                            ? 'bg-white/20 text-white'
                            : 'bg-[var(--surface-2,#EDF1F7)] dark:bg-[var(--surface-2,#1A2940)] text-[var(--ink-2,#3E4C63)] dark:text-[var(--ink-2,#B7C3D6)]'
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                    {isActive && <span className="shrink-0 w-1.5 h-1.5 rounded-full bg-[var(--accent,#F28C28)]" />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  );
};
