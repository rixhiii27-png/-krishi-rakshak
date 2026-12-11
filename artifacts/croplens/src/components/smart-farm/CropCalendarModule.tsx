import { useState } from 'react';
import {
  Bell,
  BellOff,
  Calendar,
  CheckCircle2,
  Circle,
  ClipboardList,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import type {
  CropCalendarEntry,
  FarmActivityLog,
  FarmCrop,
} from '@/lib/smart-farm-types';
import { computeCropProgress } from '@/lib/smart-farm-agronomy';

interface CropCalendarModuleProps {
  crops: FarmCrop[];
  activeCrop: FarmCrop | null;
  calendarEntries: CropCalendarEntry[];
  activities: FarmActivityLog[];
  onSelectActiveCrop: (cropId: string) => void;
  onAddCrop: (input: {
    cropName: string;
    variety?: string;
    category: string;
    areaAcres: number;
    sowingDate: string;
    durationDays: number;
    season: string;
  }) => Promise<void>;
  onDeleteCrop: (cropId: string) => Promise<void>;
  onToggleEntryComplete: (entry: CropCalendarEntry) => Promise<void>;
  onToggleEntryReminder: (entry: CropCalendarEntry) => Promise<void>;
  onAddCustomEntry: (input: {
    farmCropId: string;
    title: string;
    description: string;
    dueDate: string;
  }) => Promise<void>;
  onDeleteEntry: (entryId: string) => Promise<void>;
  onRegenerateCalendar: (crop: FarmCrop) => Promise<void>;
  onLogActivity: (input: {
    farmCropId: string;
    date: string;
    category: string;
    title: string;
    notes: string;
  }) => Promise<void>;
}

export function CropCalendarModule({
  crops,
  activeCrop,
  calendarEntries,
  activities,
  onSelectActiveCrop,
  onAddCrop,
  onDeleteCrop,
  onToggleEntryComplete,
  onToggleEntryReminder,
  onAddCustomEntry,
  onDeleteEntry,
  onRegenerateCalendar,
  onLogActivity,
}: CropCalendarModuleProps) {
  const { t, formatDate } = useI18n();
  const [showAddCrop, setShowAddCrop] = useState(false);
  const [cropName, setCropName] = useState('');
  const [variety, setVariety] = useState('');
  const [category, setCategory] = useState('Cereals');
  const [areaAcres, setAreaAcres] = useState('1.5');
  const [sowingDate, setSowingDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [durationDays, setDurationDays] = useState('120');
  const [season, setSeason] = useState('Kharif / Current Season');

  // Custom calendar task
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskDate, setTaskDate] = useState(() => new Date().toISOString().split('T')[0]);

  // Activity Log
  const [actCategory, setActCategory] = useState('Field Operation');
  const [actTitle, setActTitle] = useState('');
  const [actNotes, setActNotes] = useState('');

  const cropEntries = calendarEntries
    .filter((e) => !activeCrop || e.farmCropId === activeCrop.id)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const cropActivities = activities
    .filter((a) => !activeCrop || a.farmCropId === activeCrop.id)
    .slice(0, 12);

  const progress = activeCrop ? computeCropProgress(activeCrop) : null;
  const completedCount = cropEntries.filter((e) => e.completed).length;

  const handleCreateCrop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cropName.trim()) return;
    await onAddCrop({
      cropName: cropName.trim(),
      variety: variety.trim() || undefined,
      category,
      areaAcres: Math.max(0.1, parseFloat(areaAcres) || 1),
      sowingDate,
      durationDays: Math.max(25, parseInt(durationDays, 10) || 115),
      season,
    });
    setCropName('');
    setVariety('');
    setShowAddCrop(false);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCrop || !taskTitle.trim()) return;
    await onAddCustomEntry({
      farmCropId: activeCrop.id,
      title: taskTitle.trim(),
      description: taskDesc.trim() || 'Custom farmer-scheduled field activity.',
      dueDate: taskDate,
    });
    setTaskTitle('');
    setTaskDesc('');
  };

  const handleCreateActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCrop || !actTitle.trim()) return;
    await onLogActivity({
      farmCropId: activeCrop.id,
      date: new Date().toISOString().split('T')[0],
      category: actCategory,
      title: actTitle.trim(),
      notes: actNotes.trim(),
    });
    setActTitle('');
    setActNotes('');
  };

  return (
    <div className="space-y-6">
      {/* Multi-Crop Strip + Add New Crop */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {t('sf.calendar.eyebrow' as never) || 'Module 5 · Smart Crop Calendar'}
            </div>
            <h2 className="mt-0.5 text-xl font-bold text-stone-900">
              {t('sf.calendar.title' as never) || 'Dynamic Stage-by-Stage Cultivation Timeline'}
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              Anchored to each crop&apos;s actual sowing date and crop-specific agronomic stages — never a static generic checklist.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddCrop((v) => !v)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
          >
            <Plus className="h-4 w-4" />
            Add Crop Plot
          </button>
        </div>

        {/* Crop selector tabs */}
        <div className="mt-4 flex flex-wrap gap-2">
          {crops.map((crop) => {
            const isSelected = activeCrop?.id === crop.id;
            return (
              <div
                key={crop.id}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm transition-colors ${
                  isSelected
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-semibold'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectActiveCrop(crop.id)}
                  className="text-left"
                >
                  <span>{crop.cropName}</span>
                  <span className="ml-1.5 text-xs text-stone-500 tabular-nums">
                    {crop.areaAcres} ac · {crop.durationDays}d
                  </span>
                </button>
                {crops.length > 1 && (
                  <button
                    type="button"
                    onClick={() => onDeleteCrop(crop.id)}
                    className="rounded p-0.5 text-stone-400 hover:text-red-600"
                    title="Remove crop"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Add Crop Form */}
        {showAddCrop && (
          <form
            onSubmit={handleCreateCrop}
            className="mt-4 grid grid-cols-1 gap-3 border-t border-stone-200 pt-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Crop Name *</span>
              <input
                type="text"
                required
                value={cropName}
                onChange={(e) => setCropName(e.target.value)}
                placeholder="e.g., Paddy, Tomato, Cotton"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Variety (Optional)</span>
              <input
                type="text"
                value={variety}
                onChange={(e) => setVariety(e.target.value)}
                placeholder="e.g., HD-2967, Arka Rakshak"
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Actual Sowing / Transplant Date *</span>
              <input
                type="date"
                required
                value={sowingDate}
                onChange={(e) => setSowingDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Expected Cycle (Days)</span>
              <input
                type="number"
                min="25"
                max="400"
                value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Area (Acres)</span>
              <input
                type="number"
                step="0.1"
                min="0.1"
                value={areaAcres}
                onChange={(e) => setAreaAcres(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
              >
                <option value="Cereals">Cereals</option>
                <option value="Pulses">Pulses</option>
                <option value="Vegetables">Vegetables</option>
                <option value="Fruits">Fruits</option>
                <option value="Oilseeds">Oilseeds</option>
                <option value="Cash Crops">Cash Crops</option>
                <option value="Spices">Spices</option>
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-stone-700">Season</span>
              <input
                type="text"
                value={season}
                onChange={(e) => setSeason(e.target.value)}
                className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
            </label>
            <div className="flex items-end gap-2">
              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
              >
                Save &amp; Build Calendar
              </button>
            </div>
          </form>
        )}
      </section>

      {activeCrop && progress && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* 11-Stage Dynamic Timeline */}
          <section className="lg:col-span-8 rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  {activeCrop.cropName} Timeline ({completedCount}/{cropEntries.length} completed)
                </h3>
                <p className="text-xs text-stone-500 tabular-nums">
                  Sown {formatDate(activeCrop.sowingDate)} · Stage: {progress.stageLabel} · Target Harvest: {formatDate(progress.expectedHarvestDate)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRegenerateCalendar(activeCrop)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
              >
                <RefreshCw className="h-3.5 w-3.5" /> Reset Stages
              </button>
            </div>

            <div className="divide-y divide-stone-100">
              {cropEntries.map((entry) => {
                const isOverdue = !entry.completed && entry.dueDate < new Date().toISOString().split('T')[0];
                return (
                  <div key={entry.id} className="flex items-start gap-3 py-3.5">
                    <button
                      type="button"
                      onClick={() => onToggleEntryComplete(entry)}
                      className="mt-0.5 text-emerald-700 hover:text-emerald-800 shrink-0"
                      aria-label={entry.completed ? 'Mark incomplete' : 'Mark complete'}
                    >
                      {entry.completed ? (
                        <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                      ) : (
                        <Circle className="h-5 w-5 text-stone-300" />
                      )}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span
                          className={`text-sm font-semibold ${
                            entry.completed ? 'line-through text-stone-400' : 'text-stone-900'
                          }`}
                        >
                          {entry.title}
                        </span>
                        <span className="text-[11px] font-medium uppercase tracking-wide text-stone-400">
                          {entry.stageKey.replace('_', ' ')}
                        </span>
                        {entry.isCustom && (
                          <span className="text-[11px] font-semibold text-emerald-700">· Custom</span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-stone-600 leading-relaxed">{entry.description}</p>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs tabular-nums">
                        <span className={isOverdue ? 'font-semibold text-amber-700' : 'text-stone-500'}>
                          <Calendar className="mr-1 inline h-3 w-3" />
                          {formatDate(entry.dueDate)} {isOverdue ? '(Due)' : ''}
                        </span>
                        <span className="text-stone-400">
                          · Day {entry.dayOffset >= 0 ? `+${entry.dayOffset}` : entry.dayOffset}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onToggleEntryReminder(entry)}
                        className={`rounded-lg p-1.5 ${
                          entry.reminderEnabled
                            ? 'text-emerald-700 bg-emerald-50'
                            : 'text-stone-400 hover:bg-stone-100'
                        }`}
                        title={entry.reminderEnabled ? 'Reminder enabled' : 'Reminder muted'}
                      >
                        {entry.reminderEnabled ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
                      </button>
                      {entry.isCustom && (
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry.id)}
                          className="rounded-lg p-1.5 text-stone-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete custom task"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right Column: Add Custom Task + Activity History Log */}
          <div className="lg:col-span-4 space-y-6">
            <section className="rounded-2xl border border-stone-200 bg-white p-5">
              <h3 className="text-sm font-bold text-stone-900 mb-3">Add Custom Scheduled Activity</h3>
              <form onSubmit={handleCreateTask} className="space-y-3">
                <input
                  type="text"
                  required
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Activity title (e.g., Mulch spreading)"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
                <input
                  type="date"
                  required
                  value={taskDate}
                  onChange={(e) => setTaskDate(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
                />
                <textarea
                  rows={2}
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  placeholder="Notes or dosage reminders..."
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl bg-emerald-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
                >
                  Add to Calendar
                </button>
              </form>
            </section>

            <section className="rounded-2xl border border-stone-200 bg-white p-5">
              <h3 className="flex items-center gap-1.5 text-sm font-bold text-stone-900 mb-3">
                <ClipboardList className="h-4 w-4 text-emerald-700" />
                Farm Activity Log
              </h3>
              <form onSubmit={handleCreateActivity} className="space-y-2.5 mb-4">
                <select
                  value={actCategory}
                  onChange={(e) => setActCategory(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium"
                >
                  <option value="Field Operation">Field Operation</option>
                  <option value="Sowing / Transplanting">Sowing / Transplanting</option>
                  <option value="Nutrient / Compost">Nutrient / Compost</option>
                  <option value="Weeding / Inter-cultivation">Weeding / Inter-cultivation</option>
                  <option value="Harvest / Dispatch">Harvest / Dispatch</option>
                </select>
                <input
                  type="text"
                  required
                  value={actTitle}
                  onChange={(e) => setActTitle(e.target.value)}
                  placeholder="Completed work (e.g., Applied 200 kg vermicompost)"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={actNotes}
                  onChange={(e) => setActNotes(e.target.value)}
                  placeholder="Optional observation or labour count"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="w-full rounded-xl border border-emerald-700/30 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                >
                  Record Activity
                </button>
              </form>

              {cropActivities.length === 0 ? (
                <p className="text-xs text-stone-500">No field activities recorded for this crop yet.</p>
              ) : (
                <ul className="divide-y divide-stone-100">
                  {cropActivities.map((act) => (
                    <li key={act.id} className="py-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-stone-800">{act.title}</span>
                        <span className="tabular-nums text-stone-400">{formatDate(act.date)}</span>
                      </div>
                      <div className="text-stone-500">
                        {act.category}
                        {act.notes ? ` · ${act.notes}` : ''}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
