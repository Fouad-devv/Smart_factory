import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { motion, AnimatePresence } from 'framer-motion';
import { UserPlus, Pencil, Trash2, User, X, Check } from 'lucide-react';
import {
  fetchUsers,
  createUser,
  updateUser,
  deleteUser,
  type UserDto,
} from '../api/admin';
import { EmptyState } from '../components/ui/EmptyState';
import { Skeleton } from '../components/ui/Skeleton';
import { cn } from '../lib/cn';
import { userInitials, avatarColor } from '../lib/unitHelpers';

const ROLES = ['ADMIN', 'QUALITY_MANAGER', 'OPERATOR', 'DRIVER', 'MANAGER'] as const;
type Role = (typeof ROLES)[number];

const ROLE_PILL: Record<Role, string> = {
  ADMIN:           'bg-purple-50 dark:bg-purple-500/15 text-purple-700 dark:text-purple-400 border-purple-200 dark:border-purple-500/20',
  QUALITY_MANAGER: 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-200 dark:border-blue-500/20',
  OPERATOR:        'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20',
  DRIVER:          'bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-200 dark:border-amber-500/20',
  MANAGER:         'bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-400 border-indigo-200 dark:border-indigo-500/20',
};

function rolePillClass(role: string): string {
  return (
    ROLE_PILL[role as Role] ??
    'bg-slate-100 dark:bg-slate-500/15 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-500/20'
  );
}

function roleLabel(role: string): string {
  return role.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
}

interface ModalProps {
  onClose: () => void;
}

interface AddModalProps extends ModalProps {
  onSuccess: () => void;
}

function AddUserModal({ onClose, onSuccess }: AddModalProps) {
  const [form, setForm] = useState({
    firstName: '', lastName: '', email: '', username: '', role: 'OPERATOR' as Role,
  });

  const { mutate, isPending } = useMutation({
    mutationFn: () => createUser(form),
    onSuccess: () => {
      toast.success('User created — invite sent');
      onSuccess();
      onClose();
    },
    onError: (err: any) => {
      const msg = err?.response?.data?.message
        ?? err?.response?.data?.detail
        ?? err?.response?.data
        ?? 'Failed to create user';
      toast.error(typeof msg === 'string' ? msg : 'Failed to create user');
    },
  });

  const field = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm(f => ({ ...f, [key]: e.target.value })),
  });

  const valid =
    form.firstName.trim() &&
    form.lastName.trim() &&
    form.email.trim() &&
    form.username.trim();

  return (
    <ModalShell title="Add User" onClose={onClose}>
      <div className="p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name" required>
            <input className="input" placeholder="Jane" {...field('firstName')} />
          </Field>
          <Field label="Last name" required>
            <input className="input" placeholder="Smith" {...field('lastName')} />
          </Field>
        </div>
        <Field label="Email" required>
          <input className="input" type="email" placeholder="jane@example.com" {...field('email')} />
        </Field>
        <Field label="Username" required>
          <input className="input" placeholder="jane.smith" {...field('username')} />
        </Field>
        <Field label="Role">
          <select className="input" {...field('role')}>
            {ROLES.map(r => (
              <option key={r} value={r}>{roleLabel(r)}</option>
            ))}
          </select>
        </Field>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          A temporary password will be generated and sent to the user's email.
        </p>
      </div>
      <ModalFooter
        onCancel={onClose}
        onConfirm={() => mutate()}
        loading={isPending}
        disabled={!valid}
        confirmLabel="Create & Send Invite"
      />
    </ModalShell>
  );
}

interface EditModalProps extends ModalProps {
  user: UserDto;
  onSuccess: () => void;
}

function EditUserModal({ user, onClose, onSuccess }: EditModalProps) {
  const [form, setForm] = useState({
    firstName: user.firstName,
    lastName: user.lastName,
    email: user.email,
    role: user.role as Role,
    enabled: user.enabled,
  });

  const { mutate, isPending } = useMutation({
    mutationFn: () => updateUser(user.id, form),
    onSuccess: () => {
      toast.success('User updated');
      onSuccess();
      onClose();
    },
    onError: () => toast.error('Failed to update user'),
  });

  const field = (key: keyof Omit<typeof form, 'enabled'>) => ({
    value: form[key] as string,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
      setForm(f => ({ ...f, [key]: e.target.value })),
  });

  return (
    <ModalShell title={`Edit — ${user.username}`} onClose={onClose}>
      <div className="p-5 space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="First name" required>
            <input className="input" {...field('firstName')} />
          </Field>
          <Field label="Last name" required>
            <input className="input" {...field('lastName')} />
          </Field>
        </div>
        <Field label="Email" required>
          <input className="input" type="email" {...field('email')} />
        </Field>
        <Field label="Role">
          <select className="input" {...field('role')}>
            {ROLES.map(r => (
              <option key={r} value={r}>{roleLabel(r)}</option>
            ))}
          </select>
        </Field>
        <label className="flex items-center gap-3 cursor-pointer select-none">
          <div
            onClick={() => setForm(f => ({ ...f, enabled: !f.enabled }))}
            className={cn(
              'relative w-10 h-6 rounded-full transition-colors duration-200',
              form.enabled ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-700'
            )}
          >
            <span
              className={cn(
                'absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform duration-200',
                form.enabled ? 'translate-x-5' : 'translate-x-1'
              )}
            />
          </div>
          <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
            {form.enabled ? 'Active' : 'Inactive'}
          </span>
        </label>
      </div>
      <ModalFooter
        onCancel={onClose}
        onConfirm={() => mutate()}
        loading={isPending}
        disabled={!form.firstName.trim() || !form.lastName.trim() || !form.email.trim()}
        confirmLabel="Save Changes"
      />
    </ModalShell>
  );
}

function ModalShell({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 dark:bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 20, scale: 0.98 }}
        transition={{ duration: 0.18 }}
        className="relative w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl"
      >
        <div className="flex items-center justify-between p-5 border-b border-slate-200 dark:border-white/5">
          <h3 className="text-base font-bold text-slate-900 dark:text-white">{title}</h3>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {children}
      </motion.div>
    </div>
  );
}

function Field({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1.5">
        {label}
        {required && <span className="text-red-500 ml-0.5">*</span>}
      </label>
      {children}
    </div>
  );
}

function ModalFooter({
  onCancel, onConfirm, loading, disabled, confirmLabel,
}: {
  onCancel: () => void;
  onConfirm: () => void;
  loading: boolean;
  disabled: boolean;
  confirmLabel: string;
}) {
  return (
    <div className="flex gap-3 p-5 pt-0">
      <button onClick={onCancel} className="flex-1 btn-secondary py-2.5 text-sm">
        Cancel
      </button>
      <button
        onClick={onConfirm}
        disabled={disabled || loading}
        className="flex-1 btn-primary py-2.5 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? (
          <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
        ) : (
          <Check className="w-4 h-4" />
        )}
        {confirmLabel}
      </button>
    </div>
  );
}

function UserRowSkeleton() {
  return (
    <div className="grid grid-cols-[1fr_auto_auto_auto] gap-4 items-center px-5 py-4 border-b border-slate-200 dark:border-white/5">
      <div className="flex items-center gap-3">
        <Skeleton className="w-9 h-9 rounded-xl shrink-0" />
        <div className="space-y-1.5">
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-3 w-40" />
        </div>
      </div>
      <Skeleton className="h-5 w-24 rounded-full" />
      <Skeleton className="h-5 w-16 rounded-full" />
      <div className="flex gap-2">
        <Skeleton className="w-7 h-7 rounded-lg" />
        <Skeleton className="w-7 h-7 rounded-lg" />
      </div>
    </div>
  );
}

interface DeleteConfirmRowProps {
  user: UserDto;
  onCancel: () => void;
  onConfirm: () => void;
  loading: boolean;
}

function DeleteConfirmRow({ user, onCancel, onConfirm, loading }: DeleteConfirmRowProps) {
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      transition={{ duration: 0.15 }}
      className="overflow-hidden"
    >
      <div className="flex items-center justify-between gap-3 px-5 py-3 bg-red-50 dark:bg-red-500/10 border-b border-red-200 dark:border-red-500/20">
        <p className="text-sm text-red-700 dark:text-red-400">
          Delete <span className="font-semibold">{user.username}</span>? This cannot be undone.
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onCancel}
            className="text-xs font-medium px-3 py-1.5 rounded-lg bg-white dark:bg-white/10 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/15 transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className="text-xs font-medium px-3 py-1.5 rounded-lg bg-red-600 text-white hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            {loading ? (
              <span className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin inline-block" />
            ) : (
              'Delete'
            )}
          </button>
        </div>
      </div>
    </motion.div>
  );
}

interface UserRowProps {
  user: UserDto;
  pendingDelete: boolean;
  deleteLoading: boolean;
  onEdit: (u: UserDto) => void;
  onDeleteRequest: (u: UserDto) => void;
  onDeleteCancel: () => void;
  onDeleteConfirm: (u: UserDto) => void;
}

function UserRow({
  user, pendingDelete, deleteLoading, onEdit, onDeleteRequest, onDeleteCancel, onDeleteConfirm,
}: UserRowProps) {
  const initials = userInitials(`${user.firstName} ${user.lastName}`.trim() || user.username);
  const gradient = avatarColor(`${user.firstName} ${user.lastName}`.trim() || user.username);

  return (
    <>
      <motion.div
        layout
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.15 }}
        className="grid grid-cols-[1fr_auto_auto_auto] gap-4 items-center px-5 py-4 border-b border-slate-200 dark:border-white/5 hover:bg-slate-50 dark:hover:bg-white/[0.02] transition-colors"
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${gradient} flex items-center justify-center text-xs font-bold text-white shrink-0`}>
            {initials}
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {user.firstName || user.lastName
                ? `${user.firstName} ${user.lastName}`.trim()
                : user.username}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-500 truncate">{user.email}</p>
          </div>
        </div>

        <span className={cn('text-xs font-semibold px-2.5 py-0.5 rounded-full border', rolePillClass(user.role))}>
          {roleLabel(user.role)}
        </span>

        <span
          className={cn(
            'text-xs font-semibold px-2.5 py-0.5 rounded-full border',
            user.enabled
              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-200 dark:border-emerald-500/20'
              : 'bg-red-50 dark:bg-red-500/15 text-red-700 dark:text-red-400 border-red-200 dark:border-red-500/20'
          )}
        >
          {user.enabled ? 'Active' : 'Inactive'}
        </span>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => onEdit(user)}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors"
            title="Edit user"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => onDeleteRequest(user)}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/10 transition-colors"
            title="Delete user"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </motion.div>

      <AnimatePresence>
        {pendingDelete && (
          <DeleteConfirmRow
            user={user}
            onCancel={onDeleteCancel}
            onConfirm={() => onDeleteConfirm(user)}
            loading={deleteLoading}
          />
        )}
      </AnimatePresence>
    </>
  );
}

export default function AdminPage() {
  const [addOpen, setAddOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<UserDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const queryClient = useQueryClient();

  const { data: users, isLoading } = useQuery({
    queryKey: ['admin-users'],
    queryFn: fetchUsers,
  });

  const { mutate: doDelete, isPending: deleteLoading } = useMutation({
    mutationFn: (id: string) => deleteUser(id),
    onSuccess: () => {
      toast.success('User deleted');
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ['admin-users'] });
    },
    onError: () => toast.error('Failed to delete user'),
  });

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['admin-users'] });

  return (
    <div>
      <div className="flex items-start justify-between mb-6 gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-white">Administration</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Manage users and access
          </p>
        </div>
        <button
          onClick={() => setAddOpen(true)}
          className="btn-primary py-2 px-4 text-sm shrink-0"
        >
          <UserPlus className="w-4 h-4" />
          Add User
        </button>
      </div>

      <div className="surface overflow-hidden">
        <div className="grid grid-cols-[1fr_auto_auto_auto] gap-4 px-5 py-3 border-b border-slate-200 dark:border-white/5">
          {['User', 'Role', 'Status', 'Actions'].map(h => (
            <div key={h} className="text-xs font-semibold text-slate-500 dark:text-slate-500 uppercase tracking-wider">
              {h}
            </div>
          ))}
        </div>

        {isLoading ? (
          Array.from({ length: 5 }).map((_, i) => <UserRowSkeleton key={i} />)
        ) : !users?.length ? (
          <EmptyState
            icon={User}
            title="No users yet"
            description="Add a user to get started."
          />
        ) : (
          <AnimatePresence initial={false}>
            {users.map(u => (
              <UserRow
                key={u.id}
                user={u}
                pendingDelete={deleteTarget === u.id}
                deleteLoading={deleteLoading}
                onEdit={setEditTarget}
                onDeleteRequest={usr => setDeleteTarget(deleteTarget === usr.id ? null : usr.id)}
                onDeleteCancel={() => setDeleteTarget(null)}
                onDeleteConfirm={usr => doDelete(usr.id)}
              />
            ))}
          </AnimatePresence>
        )}
      </div>

      <AnimatePresence>
        {addOpen && (
          <AddUserModal onClose={() => setAddOpen(false)} onSuccess={invalidate} />
        )}
        {editTarget && (
          <EditUserModal
            user={editTarget}
            onClose={() => setEditTarget(null)}
            onSuccess={invalidate}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
