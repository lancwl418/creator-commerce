'use client';

import { useMemo, useState } from 'react';

interface Props {
  suggestedVersion: number;
  /** Name of the version currently open, if any (shown as a hint). */
  initialName?: string;
  saving: boolean;
  onCancel: () => void;
  onSave: (name: string) => void;
}

/**
 * Name a new version. The suggested format is "PO - Customer - vN"; the rep
 * can fill those parts or type any name they like.
 */
export default function PromoSaveDialog({ suggestedVersion, initialName, saving, onCancel, onSave }: Props) {
  const [po, setPo] = useState('');
  const [customer, setCustomer] = useState('');
  const [version, setVersion] = useState(`v${suggestedVersion}`);
  const [customName, setCustomName] = useState<string | null>(null);

  const composed = useMemo(
    () => [po.trim(), customer.trim(), version.trim()].filter(Boolean).join(' - '),
    [po, customer, version],
  );
  const name = (customName ?? composed).trim();

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name && !saving) onSave(name);
  };

  const field = 'w-full rounded-md border border-gray-300 px-2.5 py-1.5 text-sm outline-none focus:border-blue-500';

  return (
    <div className="fixed inset-0 z-[180] flex items-center justify-center bg-black/40 p-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-xl bg-white p-5 shadow-2xl">
        <h2 className="text-base font-semibold text-gray-900">Save as a new version</h2>
        {initialName && (
          <p className="mt-1 text-xs text-gray-500">Saving keeps “{initialName}” as it was and adds a new version.</p>
        )}

        <div className="mt-4 grid grid-cols-3 gap-2">
          <label className="text-xs text-gray-600">
            PO
            <input value={po} onChange={(e) => { setPo(e.target.value); setCustomName(null); }} className={field} placeholder="PO1234" />
          </label>
          <label className="text-xs text-gray-600">
            Customer
            <input value={customer} onChange={(e) => { setCustomer(e.target.value); setCustomName(null); }} className={field} placeholder="ACME" />
          </label>
          <label className="text-xs text-gray-600">
            Version
            <input value={version} onChange={(e) => { setVersion(e.target.value); setCustomName(null); }} className={field} />
          </label>
        </div>

        <label className="mt-3 block text-xs text-gray-600">
          Name
          <input
            value={customName ?? composed}
            onChange={(e) => setCustomName(e.target.value)}
            className={field}
            placeholder="PO - Customer - v1"
            maxLength={200}
          />
        </label>

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-md border border-gray-200 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50">
            Cancel
          </button>
          <button
            type="submit"
            disabled={!name || saving}
            className="rounded-md bg-blue-600 px-4 py-1.5 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
}
