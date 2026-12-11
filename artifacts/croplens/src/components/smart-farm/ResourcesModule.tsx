import { useState } from 'react';
import {
  AlertTriangle,
  Minus,
  Package,
  Plus,
  Trash2,
} from 'lucide-react';
import { useI18n } from '@/components/i18n-context';
import type { FarmResource, ResourceCategory } from '@/lib/smart-farm-types';

interface ResourcesModuleProps {
  resources: FarmResource[];
  onSaveResource: (item: Omit<FarmResource, 'id' | 'userId' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdateQuantity: (resource: FarmResource, delta: number) => Promise<void>;
  onDeleteResource: (id: string) => Promise<void>;
}

const RESOURCE_CATEGORIES: Array<{ value: ResourceCategory; label: string }> = [
  { value: 'seeds', label: 'Seeds' },
  { value: 'fertilizers', label: 'Fertilizers' },
  { value: 'organic_manure', label: 'Organic Manure / Compost' },
  { value: 'water', label: 'Water / Storage' },
  { value: 'equipment', label: 'Equipment & Tools' },
  { value: 'labour', label: 'Labour Hours / Days' },
  { value: 'transport', label: 'Transport / Crates' },
  { value: 'other', label: 'Other Inputs' },
];

export function ResourcesModule({
  resources,
  onSaveResource,
  onUpdateQuantity,
  onDeleteResource,
}: ResourcesModuleProps) {
  const { t, formatNumber } = useI18n();
  const [filterCat, setFilterCat] = useState<string>('all');

  const [name, setName] = useState('');
  const [category, setCategory] = useState<ResourceCategory>('seeds');
  const [quantity, setQuantity] = useState('50');
  const [unit, setUnit] = useState('kg');
  const [lowStockThreshold, setLowStockThreshold] = useState('10');
  const [notes, setNotes] = useState('');

  const lowStockCount = resources.filter((r) => r.quantity <= r.lowStockThreshold).length;
  const visible =
    filterCat === 'all' ? resources : resources.filter((r) => r.category === filterCat);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await onSaveResource({
      name: name.trim(),
      category,
      quantity: Math.max(0, Number(quantity) || 0),
      unit: unit.trim() || 'units',
      lowStockThreshold: Math.max(0, Number(lowStockThreshold) || 0),
      notes: notes.trim(),
    });
    setName('');
    setNotes('');
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-emerald-700">
              {t('sf.resources.eyebrow' as never) || 'Module 10 · Smart Farm Resource Management'}
            </div>
            <h2 className="mt-0.5 text-xl font-bold text-stone-900">
              {t('sf.resources.title' as never) || 'Farm Input Inventory & Low-Stock Tracker'}
            </h2>
            <p className="mt-1 text-sm text-stone-600">
              Track seeds, fertilizers, organic compost, water reserves, tools, labour, and transport crates with automated low-stock alerts.
            </p>
          </div>
          <div className="flex items-center gap-3 text-xs font-semibold tabular-nums">
            <span className="text-stone-600">{resources.length} items</span>
            <span>·</span>
            <span className={lowStockCount > 0 ? 'text-amber-700' : 'text-emerald-700'}>
              {lowStockCount} low stock
            </span>
          </div>
        </div>

        <form onSubmit={handleAdd} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <label className="block lg:col-span-2">
            <span className="text-xs font-semibold text-stone-700">Resource Name *</span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Certified Wheat Seed, Vermicompost"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-stone-700">Category</span>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ResourceCategory)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              {RESOURCE_CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-stone-700">Quantity</span>
            <input
              type="number"
              min="0"
              step="0.5"
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-stone-700">Unit</span>
            <input
              type="text"
              required
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              placeholder="kg, bags, L, hrs"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-stone-700">Low-Stock Alert At</span>
            <input
              type="number"
              min="0"
              step="0.5"
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm tabular-nums"
            />
          </label>
          <label className="block sm:col-span-2 lg:col-span-4">
            <span className="text-xs font-semibold text-stone-700">Usage Notes (Optional)</span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Storage location, batch date, or supplier"
              className="mt-1 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
            />
          </label>
          <div className="flex items-end lg:col-span-2">
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800"
            >
              <Plus className="h-4 w-4" /> Add Resource
            </button>
          </div>
        </form>
      </section>

      {/* Filter & Inventory Table */}
      <section className="rounded-2xl border border-stone-200 bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h3 className="flex items-center gap-2 text-base font-bold text-stone-900">
            <Package className="h-4 w-4 text-emerald-700" />
            Current Farm Inventory ({visible.length})
          </h3>
          <select
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value)}
            className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-700"
          >
            <option value="all">All Categories</option>
            {RESOURCE_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>{c.label}</option>
            ))}
          </select>
        </div>

        {visible.length === 0 ? (
          <div className="rounded-xl border border-stone-100 bg-stone-50 p-5 text-sm text-stone-600">
            No resources logged in this category yet. Add your seeds, compost, manure, or equipment above to track stock levels.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 text-xs font-semibold text-stone-500">
                <tr>
                  <th className="py-2 pr-3">Item</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Stock Level</th>
                  <th className="py-2 pr-3">Alert At</th>
                  <th className="py-2 pr-3">Quick Adjust</th>
                  <th className="py-2 text-right">Remove</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {visible.map((res) => {
                  const isLow = res.quantity <= res.lowStockThreshold;
                  return (
                    <tr key={res.id}>
                      <td className="py-3 pr-3">
                        <div className="font-semibold text-stone-900">{res.name}</div>
                        {res.notes && <div className="text-xs text-stone-500">{res.notes}</div>}
                      </td>
                      <td className="py-3 pr-3 text-xs capitalize text-stone-600 whitespace-nowrap">
                        {res.category.replace('_', ' ')}
                      </td>
                      <td className="py-3 pr-3 tabular-nums whitespace-nowrap">
                        <span
                          className={`font-bold ${
                            isLow ? 'text-amber-700' : 'text-stone-900'
                          }`}
                        >
                          {formatNumber(res.quantity, { maximumFractionDigits: 1 })} {res.unit}
                        </span>
                        {isLow && (
                          <span className="ml-2 inline-flex items-center gap-0.5 text-xs font-semibold text-amber-700">
                            <AlertTriangle className="h-3 w-3" /> Low
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-3 tabular-nums text-xs text-stone-500 whitespace-nowrap">
                        {res.lowStockThreshold} {res.unit}
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(res, -1)}
                            className="rounded-lg border border-stone-300 p-1 text-stone-700 hover:bg-stone-50"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onUpdateQuantity(res, 1)}
                            className="rounded-lg border border-stone-300 p-1 text-stone-700 hover:bg-stone-50"
                            aria-label="Increase quantity"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteResource(res.id)}
                          className="rounded-lg p-1 text-stone-400 hover:bg-red-50 hover:text-red-600"
                          title="Delete resource"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
