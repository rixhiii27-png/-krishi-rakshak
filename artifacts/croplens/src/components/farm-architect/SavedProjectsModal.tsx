import { useEffect, useState } from 'react';
import {
  Cloud,
  Copy,
  FolderOpen,
  HardDrive,
  Loader2,
  Pencil,
  Trash2,
  X,
  Check,
  LogIn,
} from 'lucide-react';
import { useFirebaseAuth } from '@/components/firebase-auth-context';
import {
  deleteFarmDesign,
  duplicateFarmDesign,
  listSavedDesigns,
  saveFarmDesign,
} from './farm-architect-firestore';
import type { FarmDesign } from './types';

interface SavedProjectsModalProps {
  open: boolean;
  onClose: () => void;
  currentDesignId: string;
  onLoadDesign: (design: FarmDesign) => void;
  onNotice: (msg: string) => void;
}

export function SavedProjectsModal({
  open,
  onClose,
  currentDesignId,
  onLoadDesign,
  onNotice,
}: SavedProjectsModalProps) {
  const { user, signInWithGoogle } = useFirebaseAuth();
  const [designs, setDesigns] = useState<FarmDesign[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadList = async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await listSavedDesigns();
      setDesigns(items);
    } catch (err: any) {
      setError(err?.message || 'Unable to load saved farm designs.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      void loadList();
    }
  }, [open, user?.uid]);

  if (!open) return null;

  const handleRenameSubmit = async (design: FarmDesign) => {
    const trimmed = renameText.trim();
    if (!trimmed) {
      setRenamingId(null);
      return;
    }
    setBusyId(design.id);
    try {
      await saveFarmDesign({ ...design, farmName: trimmed });
      setRenamingId(null);
      onNotice(`Renamed design to "${trimmed}"`);
      await loadList();
    } catch (err: any) {
      setError(err?.message || 'Failed to rename design.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDuplicate = async (design: FarmDesign) => {
    setBusyId(design.id);
    try {
      await duplicateFarmDesign(design);
      onNotice(`Duplicated "${design.farmName}"`);
      await loadList();
    } catch (err: any) {
      setError(err?.message || 'Failed to duplicate design.');
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (design: FarmDesign) => {
    setBusyId(design.id);
    try {
      await deleteFarmDesign(design.id);
      onNotice(`Deleted "${design.farmName}"`);
      setDesigns((prev) => prev.filter((d) => d.id !== design.id));
    } catch (err: any) {
      setError(err?.message || 'Failed to delete design.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-3 sm:p-6">
      <div className="w-full max-w-2xl rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-[#f6faf8]">
          <div>
            <h2 className="text-lg font-bold text-[#15352b] flex items-center gap-2">
              <FolderOpen className="w-5 h-5 text-emerald-700" />
              Saved 3D Farm Projects
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 flex items-center gap-1.5">
              {user ? (
                <>
                  <Cloud className="w-3.5 h-3.5 text-emerald-700" />
                  Synced securely to your Firebase account ({user.email || user.displayName})
                </>
              ) : (
                <>
                  <HardDrive className="w-3.5 h-3.5 text-slate-500" />
                  Saved on this device · Sign in to sync across devices
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70"
            aria-label="Close Saved Projects"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-3 flex-1">
          {!user && (
            <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
              <p className="text-xs text-emerald-950">
                Sign in with Google to store your 3D farm designs in Cloud Firestore and reopen them on any device.
              </p>
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
              >
                <LogIn className="w-3.5 h-3.5" />
                Sign In with Google
              </button>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-12 flex flex-col items-center justify-center text-slate-500 gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-700" />
              <span className="text-xs">Loading your saved farm projects...</span>
            </div>
          ) : designs.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-slate-300 rounded-xl bg-slate-50">
              <p className="text-sm font-semibold text-slate-800">No saved farm designs yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Customize a template or generate a farm with AI, then click Save to store it here.
              </p>
            </div>
          ) : (
            designs.map((d) => {
              const isCurrent = d.id === currentDesignId;
              const isBusy = busyId === d.id;
              return (
                <div
                  key={d.id}
                  className={`p-4 rounded-xl border transition-colors ${
                    isCurrent ? 'border-emerald-600 bg-emerald-50/40' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      {renamingId === d.id ? (
                        <div className="flex items-center gap-2">
                          <input
                            type="text"
                            value={renameText}
                            onChange={(e) => setRenameText(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleRenameSubmit(d);
                              if (e.key === 'Escape') setRenamingId(null);
                            }}
                            autoFocus
                            className="flex-1 px-2.5 py-1 text-sm rounded-md border border-emerald-500 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => void handleRenameSubmit(d)}
                            className="p-1.5 rounded-md bg-emerald-700 text-white hover:bg-emerald-800"
                            aria-label="Confirm rename"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <h3 className="text-sm font-bold text-slate-900 truncate">{d.farmName}</h3>
                      )}
                      <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-2 tabular-nums">
                        <span>
                          {d.landArea} {d.landUnit}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{d.objects.length} zones</span>
                        <span aria-hidden="true">·</span>
                        <span>Updated {new Date(d.updatedAt).toLocaleDateString()}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          onLoadDesign(d);
                          onClose();
                        }}
                        className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg whitespace-nowrap"
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => {
                          setRenamingId(d.id);
                          setRenameText(d.farmName);
                        }}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                        title="Rename"
                        aria-label="Rename design"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDuplicate(d)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                        title="Duplicate"
                        aria-label="Duplicate design"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(d)}
                        className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                        title="Delete"
                        aria-label="Delete design"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
