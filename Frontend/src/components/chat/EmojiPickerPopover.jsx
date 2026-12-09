import React, { useMemo, useState } from 'react';
import { Plus, Search, Clock } from 'lucide-react';
import {
  EMOJI_CATEGORIES,
  QUICK_REACTION_EMOJIS,
  getRecentEmojis,
  recordRecentEmoji
} from './chatUtils';

export function QuickReactionBar({ onSelect, onOpenFullPicker, activeEmojis = [] }) {
  return (
    <div
      className="flex items-center justify-between sm:justify-start gap-0.5 sm:gap-1 px-1.5 sm:px-2 py-1.5 rounded-full bg-white dark:bg-[#233138] border border-slate-200 dark:border-[#374248] shadow-xl max-w-[calc(100vw-1.5rem)]"
      role="toolbar"
      aria-label="Quick message reactions"
    >
      {QUICK_REACTION_EMOJIS.map((emoji) => {
        const isActive = activeEmojis.includes(emoji);
        return (
          <button
            key={emoji}
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              recordRecentEmoji(emoji);
              onSelect(emoji);
            }}
            aria-label={`React with ${emoji}`}
            className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-lg sm:text-xl transition-transform hover:scale-125 focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
              isActive ? 'bg-emerald-100 dark:bg-emerald-900/50 ring-1 ring-emerald-500/40' : 'hover:bg-slate-100 dark:hover:bg-[#2a3942]'
            }`}
          >
            {emoji}
          </button>
        );
      })}
      {onOpenFullPicker && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onOpenFullPicker();
          }}
          aria-label="More emojis"
          title="More emojis"
          className="w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-[#2a3942] hover:bg-slate-200 dark:hover:bg-[#374248] transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500 shrink-0"
        >
          <Plus className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}

export function FullEmojiPicker({ onSelect, className = '' }) {
  const [activeCategory, setActiveCategory] = useState('smileys');
  const [query, setQuery] = useState('');
  const [recent, setRecent] = useState(() => getRecentEmojis());

  const handlePick = (emoji) => {
    setRecent(recordRecentEmoji(emoji));
    onSelect(emoji);
  };

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const cat = EMOJI_CATEGORIES.find((c) => c.id === activeCategory) || EMOJI_CATEGORIES[0];
      return cat.items;
    }
    return EMOJI_CATEGORIES.flatMap((cat) => cat.items).filter(
      (item) => item.k.includes(q) || item.e.includes(q)
    );
  }, [activeCategory, query]);

  return (
    <div
      className={`w-[min(calc(100vw-1.5rem),336px)] rounded-2xl bg-white dark:bg-[#233138] border border-slate-200 dark:border-[#374248] shadow-2xl overflow-hidden ${className}`}
      role="dialog"
      aria-label="Emoji picker"
      onClick={(e) => e.stopPropagation()}
    >
      {/* Search box */}
      <div className="p-2.5 border-b border-slate-100 dark:border-[#2a3942]">
        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-[#111b21]">
          <Search className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search emojis..."
            aria-label="Search emojis"
            className="w-full bg-transparent text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Category tabs */}
      {!query.trim() && (
        <div className="flex items-center justify-between px-2 py-1.5 border-b border-slate-100 dark:border-[#2a3942] bg-slate-50/70 dark:bg-[#1b272e]">
          {EMOJI_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setActiveCategory(cat.id)}
              title={cat.label}
              aria-label={cat.label}
              className={`flex-1 py-1.5 rounded-lg text-sm font-semibold transition-colors flex items-center justify-center gap-1 ${
                activeCategory === cat.id
                  ? 'bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-200/70 dark:hover:bg-[#2a3942]'
              }`}
            >
              <span>{cat.icon}</span>
            </button>
          ))}
        </div>
      )}

      {/* Recently used row */}
      {!query.trim() && recent.length > 0 && (
        <div className="px-2.5 pt-2 pb-1.5 border-b border-slate-100 dark:border-[#2a3942]">
          <div className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
            <Clock className="w-3 h-3" /> Recently used
          </div>
          <div className="grid grid-cols-8 gap-0.5">
            {recent.slice(0, 8).map((emoji) => (
              <button
                key={`recent-${emoji}`}
                type="button"
                onClick={() => handlePick(emoji)}
                aria-label={`Insert ${emoji}`}
                className="w-8 h-8 rounded-lg text-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-[#2a3942] transition-transform hover:scale-110"
              >
                {emoji}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Emoji grid */}
      <div className="p-2 max-h-52 overflow-y-auto">
        {filteredItems.length === 0 ? (
          <p className="text-xs text-center text-slate-500 dark:text-slate-400 py-6">
            No matching emojis
          </p>
        ) : (
          <div className="grid grid-cols-8 gap-0.5">
            {filteredItems.map((item) => (
              <button
                key={`${activeCategory}-${item.e}`}
                type="button"
                onClick={() => handlePick(item.e)}
                title={item.k}
                aria-label={`Insert ${item.e}`}
                className="w-8 h-8 rounded-lg text-lg flex items-center justify-center hover:bg-slate-100 dark:hover:bg-[#2a3942] transition-transform hover:scale-110"
              >
                {item.e}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
