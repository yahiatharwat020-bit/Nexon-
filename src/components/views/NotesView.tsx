import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  Bold,
  CheckCircle2,
  Circle,
  Code,
  Heading2,
  Italic,
  List,
  Pin,
  Plus,
  Quote,
  Search,
  Trash2,
} from 'lucide-react';
import { useNexus } from '../../context/NexusContext';
import { NoteItem, NoteType, Subtask } from '../../types/nexus';
import { createId, formatShortDate, toDateKey } from '../../utils/date';

export const NotesView: React.FC = () => {
  const { db, updateDb, confirm, toast } = useNexus();
  const today = toDateKey();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(() => db.notes[0]?.id || null);
  const [search, setSearch] = useState('');
  const [filterFolder, setFilterFolder] = useState('all');
  const [filterType, setFilterType] = useState<'all' | NoteType>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<'updated' | 'created' | 'title'>('updated');
  const [newChecklistText, setNewChecklistText] = useState('');
  const [newFolderName, setNewFolderName] = useState('');

  const filteredNotes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return db.notes
      .filter((n) => {
        if (n.archived !== showArchived) return false;
        if (filterFolder !== 'all' && n.folder !== filterFolder) return false;
        if (filterType !== 'all' && n.type !== filterType) return false;
        if (q) {
          const hit =
            n.title.toLowerCase().includes(q) ||
            n.content.toLowerCase().includes(q) ||
            n.tags.some((t) => t.toLowerCase().includes(q));
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        if (sortBy === 'title') return a.title.localeCompare(b.title);
        if (sortBy === 'created') return b.createdAt.localeCompare(a.createdAt);
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [db.notes, showArchived, filterFolder, filterType, search, sortBy]);

  const activeNote = useMemo(
    () => db.notes.find((n) => n.id === selectedId) || filteredNotes[0] || null,
    [db.notes, selectedId, filteredNotes]
  );

  const createNote = (type: NoteType = 'quick') => {
    const now = new Date().toISOString();
    const created: NoteItem = {
      id: createId('nt'),
      title: type === 'journal' ? `Daily Journal — ${today}` : 'Untitled Note',
      content: '',
      type,
      folder: type === 'journal' ? 'Journal' : filterFolder === 'all' ? 'General' : filterFolder,
      tags: [],
      pinned: false,
      archived: false,
      checklist: [],
      createdAt: today,
      updatedAt: now,
    };
    updateDb((prev) => ({ ...prev, notes: [created, ...prev.notes] }));
    setSelectedId(created.id);
    setShowArchived(false);
  };

  const updateActiveNote = (patch: Partial<NoteItem>) => {
    if (!activeNote) return;
    const now = new Date().toISOString();
    updateDb((prev) => ({
      ...prev,
      notes: prev.notes.map((n) =>
        n.id === activeNote.id ? { ...n, ...patch, updatedAt: now } : n
      ),
    }));
  };

  const deleteNote = async (note: NoteItem) => {
    const ok = await confirm({
      title: 'Delete Note',
      message: `Permanently delete "${note.title || 'Untitled Note'}"?`,
      confirmLabel: 'Delete Note',
      destructive: true,
    });
    if (!ok) return;
    updateDb((prev) => ({ ...prev, notes: prev.notes.filter((n) => n.id !== note.id) }));
    if (selectedId === note.id) setSelectedId(null);
    toast('Note deleted.', 'info');
  };

  const applyFormatSnippet = (prefix: string, suffix = '') => {
    if (!activeNote || !textareaRef.current) return;
    const el = textareaRef.current;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = activeNote.content.slice(start, end) || 'text';
    const nextContent =
      activeNote.content.slice(0, start) + prefix + selected + suffix + activeNote.content.slice(end);
    updateActiveNote({ content: nextContent });
  };

  const addChecklistItem = () => {
    if (!activeNote || !newChecklistText.trim()) return;
    const item: Subtask = { id: createId('nc'), title: newChecklistText.trim(), completed: false };
    updateActiveNote({ checklist: [...activeNote.checklist, item] });
    setNewChecklistText('');
  };

  const addFolder = () => {
    const clean = newFolderName.trim();
    if (!clean || db.noteFolders.includes(clean)) return;
    updateDb((prev) => ({ ...prev, noteFolders: [...prev.noteFolders, clean] }));
    setNewFolderName('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#332823] dark:text-[#F7F1E8]">
            Notes & Daily Journal
          </h1>
          <p className="text-xs text-[#88776E] mt-0.5">
            Automatic local saving · Link notes to courses, tasks, or study sessions
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => createNote('journal')}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#E9D9C7] dark:border-[#352925] hover:bg-[#F7F1E8] dark:hover:bg-[#2C221E]"
          >
            New Daily Journal
          </button>
          <button
            type="button"
            onClick={() => createNote('quick')}
            className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--nexus-accent)] text-[#FFFDF9] inline-flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>New Note</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 min-h-[620px]">
        {/* Left List Column */}
        <aside className="lg:col-span-4 rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-4 flex flex-col gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[#88776E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search notes or tags..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <select
              value={filterFolder}
              onChange={(e) => setFilterFolder(e.target.value)}
              className="px-2 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
            >
              <option value="all">All Folders</option>
              {db.noteFolders.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as 'all' | NoteType)}
              className="px-2 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
            >
              <option value="all">All Types</option>
              <option value="quick">Quick</option>
              <option value="academic">Academic</option>
              <option value="personal">Personal</option>
              <option value="journal">Journal</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'updated' | 'created' | 'title')}
              className="px-2 py-1.5 text-xs rounded border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
            >
              <option value="updated">Updated</option>
              <option value="created">Created</option>
              <option value="title">Title</option>
            </select>
          </div>

          <div className="flex items-center justify-between text-xs">
            <button
              type="button"
              onClick={() => setShowArchived(!showArchived)}
              className="text-[#8B4052] dark:text-[#B77B80] hover:underline"
            >
              {showArchived ? 'View Active Notes' : 'View Archived Notes'}
            </button>
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="New folder"
                className="w-24 px-2 py-1 text-[11px] rounded border border-[#E9D9C7] dark:border-[#352925] bg-transparent"
              />
              <button
                type="button"
                onClick={addFolder}
                className="px-2 py-1 text-[11px] rounded border border-[#E9D9C7] dark:border-[#352925]"
              >
                +
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-[#E9D9C7]/60 dark:divide-[#352925]">
            {filteredNotes.length === 0 ? (
              <p className="text-xs text-[#88776E] py-10 text-center">
                No notes in this view yet.
              </p>
            ) : (
              filteredNotes.map((note) => {
                const isSelected = activeNote?.id === note.id;
                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => setSelectedId(note.id)}
                    className={`w-full text-left p-3 transition-colors ${
                      isSelected
                        ? 'bg-[#F7F1E8] dark:bg-[#2C221E]'
                        : 'hover:bg-[#F7F1E8]/50 dark:hover:bg-[#2C221E]/50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium truncate">
                        {note.title || 'Untitled Note'}
                      </p>
                      {note.pinned && <Pin className="w-3.5 h-3.5 text-[var(--nexus-accent)] shrink-0" />}
                    </div>
                    <p className="text-xs text-[#88776E] truncate mt-0.5">
                      {note.content || 'Empty note'}
                    </p>
                    <p className="text-[11px] text-[#88776E] mt-1 capitalize tabular-nums">
                      {note.folder} · {note.type} · {formatShortDate(note.createdAt)}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Editor Column */}
        <section className="lg:col-span-8 rounded-xl border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#1F1816] p-5 flex flex-col">
          {!activeNote ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-16">
              <p className="text-sm font-medium">Select or create a note</p>
              <p className="text-xs text-[#88776E] mt-1">
                Organize lecture summaries, checklists, and daily journal reflections.
              </p>
            </div>
          ) : (
            <div className="flex-1 flex flex-col gap-4">
              {/* Editor Top Actions */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E9D9C7] dark:border-[#352925]">
                <input
                  type="text"
                  value={activeNote.title}
                  onChange={(e) => updateActiveNote({ title: e.target.value })}
                  className="flex-1 min-w-[200px] text-lg font-semibold bg-transparent focus:outline-none text-[#332823] dark:text-[#F7F1E8]"
                  placeholder="Note Title"
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateActiveNote({ pinned: !activeNote.pinned })}
                    className={`p-2 rounded-lg border text-xs ${
                      activeNote.pinned
                        ? 'bg-[var(--nexus-accent)] text-[#FFFDF9] border-[var(--nexus-accent)]'
                        : 'border-[#E9D9C7] dark:border-[#352925] text-[#88776E]'
                    }`}
                    title={activeNote.pinned ? 'Unpin note' : 'Pin note'}
                  >
                    <Pin className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateActiveNote({ archived: !activeNote.archived })}
                    className="p-2 rounded-lg border border-[#E9D9C7] dark:border-[#352925] text-[#88776E] hover:text-[#332823]"
                    title={activeNote.archived ? 'Restore from archive' : 'Archive note'}
                  >
                    <Archive className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteNote(activeNote)}
                    className="p-2 rounded-lg border border-[#E9D9C7] dark:border-[#352925] text-[#88776E] hover:text-red-700"
                    title="Delete note"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Metadata & Linked Entities */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <select
                  value={activeNote.type}
                  onChange={(e) => updateActiveNote({ type: e.target.value as NoteType })}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                >
                  <option value="quick">Quick Note</option>
                  <option value="academic">Academic Note</option>
                  <option value="personal">Personal Note</option>
                  <option value="journal">Daily Journal</option>
                </select>

                <select
                  value={activeNote.folder}
                  onChange={(e) => updateActiveNote({ folder: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                >
                  {db.noteFolders.map((f) => (
                    <option key={f} value={f}>
                      Folder: {f}
                    </option>
                  ))}
                </select>

                <select
                  value={activeNote.linkedCourseId || ''}
                  onChange={(e) => updateActiveNote({ linkedCourseId: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                >
                  <option value="">Link Course (Optional)</option>
                  {db.courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.code || c.name}
                    </option>
                  ))}
                </select>

                <select
                  value={activeNote.linkedTaskId || ''}
                  onChange={(e) => updateActiveNote({ linkedTaskId: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                >
                  <option value="">Link Task (Optional)</option>
                  {db.tasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <input
                  type="text"
                  value={activeNote.tags.join(', ')}
                  onChange={(e) =>
                    updateActiveNote({
                      tags: e.target.value
                        .split(',')
                        .map((s) => s.trim())
                        .filter(Boolean),
                    })
                  }
                  placeholder="Tags (comma separated)..."
                  className="px-2.5 py-1.5 rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                />
                <select
                  value={activeNote.linkedProject || ''}
                  onChange={(e) => updateActiveNote({ linkedProject: e.target.value })}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                >
                  <option value="">Link Project (Optional)</option>
                  {db.projects.map((p) => (
                    <option key={p} value={p}>
                      Project: {p}
                    </option>
                  ))}
                </select>
              </div>

              {/* Formatting Toolbar */}
              <div className="flex items-center gap-1 p-1.5 rounded-lg bg-[#F7F1E8]/70 dark:bg-[#2C221E] border border-[#E9D9C7] dark:border-[#352925]">
                <button
                  type="button"
                  onClick={() => applyFormatSnippet('## ', '')}
                  className="p-1.5 rounded hover:bg-[#FFFDF9] dark:hover:bg-[#1F1816]"
                  title="Heading"
                >
                  <Heading2 className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => applyFormatSnippet('**', '**')}
                  className="p-1.5 rounded hover:bg-[#FFFDF9] dark:hover:bg-[#1F1816]"
                  title="Bold"
                >
                  <Bold className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => applyFormatSnippet('*', '*')}
                  className="p-1.5 rounded hover:bg-[#FFFDF9] dark:hover:bg-[#1F1816]"
                  title="Italic"
                >
                  <Italic className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => applyFormatSnippet('- ', '')}
                  className="p-1.5 rounded hover:bg-[#FFFDF9] dark:hover:bg-[#1F1816]"
                  title="Bullet item"
                >
                  <List className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => applyFormatSnippet('> ', '')}
                  className="p-1.5 rounded hover:bg-[#FFFDF9] dark:hover:bg-[#1F1816]"
                  title="Quote"
                >
                  <Quote className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => applyFormatSnippet('`', '`')}
                  className="p-1.5 rounded hover:bg-[#FFFDF9] dark:hover:bg-[#1F1816]"
                  title="Inline code"
                >
                  <Code className="w-4 h-4" />
                </button>
                <span className="ml-auto text-[11px] text-[#88776E] pr-2">Auto-saved locally</span>
              </div>

              <textarea
                ref={textareaRef}
                value={activeNote.content}
                onChange={(e) => updateActiveNote({ content: e.target.value })}
                placeholder="Write freely — lecture takeaways, project plans, or daily reflections..."
                className="flex-1 min-h-[220px] w-full p-3 text-sm leading-relaxed rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110] focus:outline-none focus:border-[var(--nexus-accent)] resize-y"
              />

              {/* Integrated Note Checklist */}
              <div className="pt-3 border-t border-[#E9D9C7] dark:border-[#352925] space-y-2">
                <p className="text-xs font-semibold">Note Checklist</p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newChecklistText}
                    onChange={(e) => setNewChecklistText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addChecklistItem();
                      }
                    }}
                    placeholder="Add checklist item..."
                    className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-[#E9D9C7] dark:border-[#352925] bg-[#FFFDF9] dark:bg-[#161110]"
                  />
                  <button
                    type="button"
                    onClick={addChecklistItem}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E9D9C7] dark:border-[#352925]"
                  >
                    Add
                  </button>
                </div>
                {activeNote.checklist.map((item) => (
                  <div key={item.id} className="flex items-center justify-between text-xs py-1">
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveNote({
                          checklist: activeNote.checklist.map((c) =>
                            c.id === item.id ? { ...c, completed: !c.completed } : c
                          ),
                        })
                      }
                      className="flex items-center gap-2 text-left"
                    >
                      {item.completed ? (
                        <CheckCircle2 className="w-4 h-4 text-[var(--nexus-accent)]" />
                      ) : (
                        <Circle className="w-4 h-4 text-[#88776E]" />
                      )}
                      <span className={item.completed ? 'line-through text-[#88776E]' : ''}>
                        {item.title}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveNote({
                          checklist: activeNote.checklist.filter((c) => c.id !== item.id),
                        })
                      }
                      className="text-[#88776E] hover:text-red-700"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
