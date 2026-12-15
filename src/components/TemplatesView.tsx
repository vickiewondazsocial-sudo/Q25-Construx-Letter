import React, { useState } from 'react';
import { Plus, Trash2, ArrowUpRight, BookTemplate } from 'lucide-react';
import { PRESET_TEMPLATES, type Letter, type TemplateItem } from '../types/letter';

interface TemplatesViewProps {
  templates: TemplateItem[];
  currentLetter: Letter | null;
  onSaveCurrentAsTemplate: (title: string, category: string) => Promise<void>;
  onApplyTemplate: (tpl: { subject: string; salutation: string; body: string }) => void;
  onDeleteTemplate: (id: string) => Promise<void>;
}

export const TemplatesView: React.FC<TemplatesViewProps> = ({
  templates,
  currentLetter,
  onSaveCurrentAsTemplate,
  onApplyTemplate,
  onDeleteTemplate,
}) => {
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Executive Correspondence');
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentLetter) return;
    const cleanTitle = title.trim() || currentLetter.subject || 'Saved Letter Template';
    setSaving(true);
    try {
      await onSaveCurrentAsTemplate(cleanTitle, category.trim() || 'General');
      setTitle('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-black/10 dark:border-white/10">
        <div>
          <p className="text-xs uppercase tracking-[0.16em] text-[#8E6B10] dark:text-[#D4AF37] font-semibold">
            Standardized Formats
          </p>
          <h1 className="font-display text-3xl font-semibold mt-1">Executive Templates</h1>
        </div>
      </div>

      {/* Save Current Draft as Template */}
      {currentLetter && (
        <form
          onSubmit={handleSave}
          className="bg-white dark:bg-[#141416] border border-black/10 dark:border-white/10 p-5 flex flex-col md:flex-row items-stretch md:items-end gap-4"
        >
          <div className="flex-1">
            <label className="block text-[11px] uppercase tracking-wider font-semibold text-[#6B655E] dark:text-[#9E978E] mb-1.5">
              Save Current Composer Content as Template
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={currentLetter.subject || 'e.g. Subcontractor Mobilization Letter'}
              className="w-full h-10 px-3 text-sm bg-[#F7F5F0] dark:bg-[#1C1C1F] border border-black/12 dark:border-white/12 focus:outline-none focus:border-[#C9A227]"
            />
          </div>
          <div className="w-full md:w-56">
            <label className="block text-[11px] uppercase tracking-wider font-semibold text-[#6B655E] dark:text-[#9E978E] mb-1.5">
              Category
            </label>
            <input
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full h-10 px-3 text-sm bg-[#F7F5F0] dark:bg-[#1C1C1F] border border-black/12 dark:border-white/12 focus:outline-none focus:border-[#C9A227]"
            />
          </div>
          <button
            type="submit"
            disabled={saving}
            className="h-10 px-5 bg-[#C9A227] hover:bg-[#D4AF37] text-[#111111] text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>{saving ? 'Saving...' : 'Save Template'}</span>
          </button>
        </form>
      )}

      {/* Custom Saved Templates */}
      {templates.length > 0 && (
        <section className="space-y-4">
          <h2 className="text-xs uppercase tracking-[0.14em] font-semibold text-[#6B655E] dark:text-[#9E978E]">
            Your Saved Templates
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {templates.map((tpl) => (
              <div
                key={tpl.id}
                className="bg-white dark:bg-[#141416] border border-black/10 dark:border-white/10 p-5 flex flex-col justify-between gap-4"
              >
                <div>
                  <div className="text-xs text-[#8E6B10] dark:text-[#D4AF37] font-medium">
                    {tpl.category || 'Correspondence'} · Saved
                  </div>
                  <h3 className="font-display text-lg font-semibold mt-1">{tpl.title}</h3>
                  <p className="text-xs text-[#6B655E] dark:text-[#9E978E] mt-1 line-clamp-1">
                    {tpl.subject}
                  </p>
                  <div
                    className="mt-3 text-xs text-[#57524C] dark:text-[#A8A29A] line-clamp-3 leading-relaxed"
                    dangerouslySetInnerHTML={{
                      __html: tpl.body.replace(/<table[\s\S]*?<\/table>/gi, '[Structured Table]'),
                    }}
                  />
                </div>
                <div className="flex items-center justify-between pt-3 border-t border-black/8 dark:border-white/8">
                  <button
                    type="button"
                    onClick={() => onApplyTemplate(tpl)}
                    className="text-xs font-semibold text-[#181615] dark:text-[#F4F1EA] hover:text-[#8E6B10] dark:hover:text-[#D4AF37] flex items-center gap-1 cursor-pointer"
                  >
                    <span>Use Template</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDeleteTemplate(tpl.id)}
                    aria-label={`Delete template ${tpl.title}`}
                    className="p-1.5 text-[#6B655E] hover:text-red-700 dark:hover:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Built-in Q25 Standard Templates */}
      <section className="space-y-4">
        <div className="flex items-center gap-2 text-xs uppercase tracking-[0.14em] font-semibold text-[#6B655E] dark:text-[#9E978E]">
          <BookTemplate className="w-3.5 h-3.5" />
          <span>Q25 Luxury Construx Standard Formats</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {PRESET_TEMPLATES.map((tpl) => (
            <div
              key={tpl.title}
              className="bg-white dark:bg-[#141416] border border-black/10 dark:border-white/10 p-5 flex flex-col justify-between gap-4"
            >
              <div>
                <div className="text-xs text-[#8E6B10] dark:text-[#D4AF37] font-medium">
                  {tpl.category} · Standard
                </div>
                <h3 className="font-display text-lg font-semibold mt-1">{tpl.title}</h3>
                <p className="text-xs text-[#6B655E] dark:text-[#9E978E] mt-1 line-clamp-1">
                  {tpl.subject}
                </p>
                <p className="mt-3 text-xs text-[#57524C] dark:text-[#A8A29A] line-clamp-3 leading-relaxed">
                  {tpl.body.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()}
                </p>
              </div>
              <div className="pt-3 border-t border-black/8 dark:border-white/8">
                <button
                  type="button"
                  onClick={() => onApplyTemplate(tpl)}
                  className="text-xs font-semibold text-[#181615] dark:text-[#F4F1EA] hover:text-[#8E6B10] dark:hover:text-[#D4AF37] flex items-center gap-1 cursor-pointer"
                >
                  <span>Load into Composer</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
