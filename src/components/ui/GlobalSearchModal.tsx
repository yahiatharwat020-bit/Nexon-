import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckSquare,
  FileText,
  GraduationCap,
  Search,
  Target,
  X,
} from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import { NavSection } from '../../types/nexus';

interface SearchResultItem {
  id: string;
  section: NavSection;
  group: 'Tasks' | 'Courses' | 'Study Topics' | 'Notes' | 'Goals' | 'Calendar Events';
  title: string;
  subtitle: string;
  icon: React.ComponentType<{ className?: string }>;
}

export const GlobalSearchModal: React.FC = () => {
  const { db, globalSearchOpen, setGlobalSearchOpen, navigateTo } = useNexus();
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setGlobalSearchOpen(!globalSearchOpen);
      } else if (e.key === 'Escape' && globalSearchOpen) {
        setGlobalSearchOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [globalSearchOpen, setGlobalSearchOpen]);

  useEffect(() => {
    if (globalSearchOpen) {
      setQuery('');
      setTypeFilter('all');
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [globalSearchOpen]);

  const allItems = useMemo<SearchResultItem[]>(() => {
    const items: SearchResultItem[] = [];

    for (const t of db.tasks) {
      items.push({
        id: t.id,
        section: 'tasks',
        group: 'Tasks',
        title: t.title,
        subtitle: `${t.category} · ${t.priority}${t.dueDate ? ` · Due ${t.dueDate}` : ''}${t.completed ? ' · Completed' : ''}`,
        icon: CheckSquare,
      });
    }

    for (const c of db.courses) {
      items.push({
        id: c.id,
        section: 'academics',
        group: 'Courses',
        title: c.code ? `${c.code} — ${c.name}` : c.name,
        subtitle: `${c.credits} credits · ${c.instructor || 'Course'}`,
        icon: GraduationCap,
      });
    }

    for (const top of db.syllabusTopics) {
      const course = db.courses.find((c) => c.id === top.courseId);
      items.push({
        id: top.id,
        section: 'academics',
        group: 'Study Topics',
        title: top.title,
        subtitle: `${course ? course.code || course.name : 'General'} · ${top.chapter} · ${(top.status || (top.completed ? 'completed' : 'not_started')).replace('_', ' ')}`,
        icon: BookOpen,
      });
    }

    for (const n of db.notes) {
      if (n.archived) continue;
      items.push({
        id: n.id,
        section: 'notes',
        group: 'Notes',
        title: n.title,
        subtitle: `${n.folder} · ${n.type}${n.tags.length > 0 ? ` · #${n.tags.join(' #')}` : ''}`,
        icon: FileText,
      });
    }

    for (const g of db.goals) {
      items.push({
        id: g.id,
        section: 'goals',
        group: 'Goals',
        title: g.title,
        subtitle: `${g.timeframe.replace('_', ' ')} · ${g.category} · Target ${g.targetDate}`,
        icon: Target,
      });
    }

    for (const ev of db.calendarEvents) {
      items.push({
        id: ev.id,
        section: 'calendar',
        group: 'Calendar Events',
        title: ev.title,
        subtitle: `${ev.date} · ${ev.startTime}–${ev.endTime}${ev.location ? ` · ${ev.location}` : ''}`,
        icon: CalendarDays,
      });
    }

    return items;
  }, [db.tasks, db.courses, db.syllabusTopics, db.notes, db.goals, db.calendarEvents]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allItems.filter((item) => {
      if (typeFilter !== 'all' && item.group !== typeFilter) return false;
      if (!q) return true;
      return item.title.toLowerCase().includes(q) || item.subtitle.toLowerCase().includes(q);
    });
  }, [allItems, query, typeFilter]);

  const grouped = useMemo(() => {
    const map = new Map<string, SearchResultItem[]>();
    for (const item of filtered.slice(0, 40)) {
      const list = map.get(item.group) || [];
      list.push(item);
      map.set(item.group, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  if (!globalSearchOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-14 sm:pt-20 px-4 bg-[#332823]/55 dark:bg-black/75 backdrop-blur-[2px]"
      onClick={() => setGlobalSearchOpen(false)}
    >
      <div
        className="w-full max-w-2xl rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Global Workspace Search"
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#E9D9C7] dark:border-[#352925]">
          <Search className="w-4 h-4 text-[#88776E] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search tasks, courses, syllabus topics, notes, goals, and events..."
            className="flex-1 bg-transparent text-sm text-[#332823] dark:text-[#F7F1E8] placeholder:text-[#88776E] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setGlobalSearchOpen(false)}
            className="p-1 rounded-md text-[#88776E] hover:text-[#332823] dark:hover:text-[#F7F1E8]"
            aria-label="Close search"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 py-2 border-b border-[#E9D9C7]/70 dark:border-[#352925] flex items-center gap-1.5 overflow-x-auto bg-[#F7F1E8]/50 dark:bg-[#161110]/50">
          {['all', 'Tasks', 'Courses', 'Study Topics', 'Notes', 'Goals', 'Calendar Events'].map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setTypeFilter(g)}
              className={`px-2.5 py-1 text-[11px] font-medium rounded-md whitespace-nowrap transition-colors ${
                typeFilter === g
                  ? 'bg-[var(--nexus-accent)] text-[#FFFDF9]'
                  : 'text-[#88776E] dark:text-[#B5A49B] hover:bg-[#E9D9C7]/50 dark:hover:bg-[#2C221E]'
              }`}
            >
              {g === 'all' ? 'All Records' : g}
            </button>
          ))}
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-3 space-y-4">
          {grouped.length === 0 ? (
            <div className="py-12 text-center text-xs text-[#88776E]">
              {allItems.length === 0
                ? 'Your workspace is empty. Use Quick Add to create tasks, notes, courses, or goals.'
                : `No matching records found for "${query}".`}
            </div>
          ) : (
            grouped.map(([groupName, items]) => (
              <div key={groupName}>
                <p className="px-2 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#88776E] dark:text-[#B5A49B]">
                  {groupName} ({items.length})
                </p>
                <div className="space-y-1">
                  {items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={`${item.group}_${item.id}`}
                        type="button"
                        onClick={() => {
                          navigateTo(item.section, item.id);
                          setGlobalSearchOpen(false);
                        }}
                        className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-left hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E] transition-colors group"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Icon className="w-4 h-4 text-[var(--nexus-accent)] dark:text-[#E9D9C7] shrink-0" />
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-[#332823] dark:text-[#F7F1E8] truncate">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-[#88776E] dark:text-[#B5A49B] truncate">
                              {item.subtitle}
                            </p>
                          </div>
                        </div>
                        <ArrowRight className="w-3.5 h-3.5 text-[#88776E] opacity-0 group-hover:opacity-100 transition-opacity shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
