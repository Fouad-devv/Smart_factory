import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { toast } from 'sonner';
import { fetchUsers } from '../api/admin';
import { createUnit, fetchUnitSites } from '../api/units';

export function AddUnitDialog({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const queryClient = useQueryClient();
  const [type, setType] = useState('refrigerator');
  const [selected, setSelected] = useState<string[]>([]);
  const sites = useQuery({ queryKey: ['unit-sites'], queryFn: fetchUnitSites });
  const users = useQuery({ queryKey: ['admin-users'], queryFn: fetchUsers });
  const truck = type === 'vehicle';
  const eligible = users.data?.filter(user => user.enabled && user.role === (truck ? 'DRIVER' : 'OPERATOR')) ?? [];
  const save = useMutation({
    mutationFn: createUnit,
    retry: false,
    onSuccess: result => {
      queryClient.invalidateQueries({ queryKey: ['units'] });
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
      if (result.assignmentsSynced) toast.success(`Unit ${result.unitCode} created`);
      else toast.info(`Unit ${result.unitCode} created. Account assignments are syncing.`);
      onCreated();
    },
  });

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  return (
    <dialog ref={dialog} aria-labelledby="add-unit-title" onCancel={event => {
      event.preventDefault();
      if (!save.isPending) onClose();
    }} className="surface m-auto w-[min(30rem,94vw)] max-h-[90dvh] overflow-y-auto rounded-2xl p-6 backdrop:bg-black/50 dark:text-white">
      <h2 id="add-unit-title" className="text-lg font-bold mb-4">Add unit</h2>
      <form onSubmit={event => {
        event.preventDefault();
        if (save.isPending || !sites.isSuccess) return;
        const form = new FormData(event.currentTarget);
        save.mutate({
          name: String(form.get('name')).trim(), unitCode: String(form.get('code')).trim(), unitType: type,
          targetTemp: Number(form.get('target')), siteId: Number(form.get('site')),
          assigneeIds: selected,
        });
      }}>
        <fieldset disabled={save.isPending} className="space-y-4">
          <label className="block text-sm">Unit name
            <input className="input mt-1" name="name" required maxLength={255} autoFocus />
          </label>
          <label className="block text-sm">Unit code
            <input className="input mt-1" name="code" required maxLength={50} pattern="[A-Za-z0-9][A-Za-z0-9._\-]*"
              title="Start with a letter or number. Use letters, numbers, dots, underscores or hyphens." />
          </label>
          <label className="block text-sm">Unit type
            <select aria-label="Unit type" className="input mt-1" value={type} onChange={e => {
              const next = e.target.value;
              if ((next === 'vehicle') !== truck) setSelected([]);
              setType(next);
            }}>
              <option value="refrigerator">Refrigerator</option><option value="freezer">Freezer</option>
              <option value="controlled_room">Cold room</option><option value="vehicle">Truck</option>
            </select>
          </label>
          <label className="block text-sm">Site
            <select aria-label="Site" className="input mt-1" name="site" required defaultValue="">
              <option value="">{sites.isPending ? 'Loading sites…' : 'Select a site'}</option>
              {sites.data?.map(site => <option key={site.id} value={site.id}>{site.name}</option>)}
            </select>
          </label>
          {sites.isError && <button type="button" className="underline text-sm" onClick={() => sites.refetch()}>Could not load sites. Retry</button>}
          <label className="block text-sm">Target temperature (°C)
            <input className="input mt-1" name="target" type="number" step="any" required />
          </label>
          <fieldset className="text-sm">
            <legend className="font-semibold mb-1">{truck ? 'Drivers' : 'Operators'} (optional)</legend>
            {truck && <p className="mb-2">Selecting a driver replaces their current truck.</p>}
            {users.isPending ? <p>Loading users…</p> : users.isError ? (
              <button type="button" className="underline" onClick={() => users.refetch()}>Could not load users. Retry</button>
            ) : eligible.length === 0 ? <p>No eligible users.</p> : (
              <div className="max-h-36 overflow-y-auto space-y-1">
                {eligible.map(user => <label className="flex items-center gap-2 py-1" key={user.id}>
                  <input type="checkbox" checked={selected.includes(user.id)} onChange={e => {
                    setSelected(e.target.checked ? [...selected, user.id] : selected.filter(id => id !== user.id));
                  }} />
                  {user.username}{truck && user.assignedUnits.length > 0 && ` (currently ${user.assignedUnits.join(', ')})`}
                </label>)}
              </div>
            )}
          </fieldset>
          <p className="text-sm text-slate-500">Admins, quality managers, and managers receive access automatically.</p>
          {save.isError && <p role="alert" className="text-sm text-red-600">
            {isAxiosError(save.error) && save.error.response?.status === 409 ? 'That unit code already exists.' :
              isAxiosError(save.error) && save.error.response?.status === 400 ? 'Check the unit details and selected users.' : 'Could not confirm creation. Check the unit list before retrying.'}
          </p>}
          <div className="flex justify-end gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
            <button className="btn-primary disabled:opacity-50" disabled={!sites.data?.length || save.isPending}>
              {save.isPending ? 'Creating…' : 'Create unit'}
            </button>
          </div>
        </fieldset>
      </form>
    </dialog>
  );
}
