import { FormEvent, useCallback, useEffect, useState } from 'react';
import { KeyRound, Trash2, UserPlus } from 'lucide-react';
import { useApp } from '../../context/AppContext';

interface StaffMember {
  id: number;
  username: string;
  fullName: string;
  role: string;
  lastLoginAt: string | null;
  createdAt: string;
}

export function AdminStaffTab() {
  const { apiFetch, showToast } = useApp();
  const [rows, setRows] = useState<StaffMember[]>([]);
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [resetId, setResetId] = useState<number | null>(null);
  const [resetPassword, setResetPassword] = useState('');

  const load = useCallback(async () => {
    const res = await apiFetch('/api/admin/staff');
    if (res.ok) {
      const data = await res.json();
      setRows(data.staff ?? []);
    }
  }, [apiFetch]);

  useEffect(() => {
    void load();
  }, [load]);

  const addStaff = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/admin/staff', {
        method: 'POST',
        body: JSON.stringify({ username, fullName, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data.error || 'Personel hesabı oluşturulamadı.');
        return;
      }
      setRows((prev) => [data.staff, ...prev]);
      setUsername('');
      setFullName('');
      setPassword('');
      showToast(data.message || 'Personel hesabı oluşturuldu.');
    } catch {
      setFormError('Bağlantı hatası.');
    } finally {
      setSubmitting(false);
    }
  };

  const removeStaff = async (member: StaffMember) => {
    if (!window.confirm(`"${member.fullName}" personel hesabı silinsin mi?`)) return;
    const res = await apiFetch(`/api/admin/staff/${member.id}`, { method: 'DELETE' });
    if (res.ok) {
      setRows((prev) => prev.filter((r) => r.id !== member.id));
      if (resetId === member.id) {
        setResetId(null);
        setResetPassword('');
      }
      showToast('Personel hesabı silindi.', 'info');
    } else {
      const data = await res.json().catch(() => ({}));
      showToast(data.error || 'Personel hesabı silinemedi.', 'error');
    }
  };

  const saveReset = async (id: number) => {
    if (resetPassword.length < 6) {
      showToast('Yeni şifre en az 6 karakter olmalıdır.', 'error');
      return;
    }
    const res = await apiFetch(`/api/admin/staff/${id}/password`, {
      method: 'PATCH',
      body: JSON.stringify({ newPassword: resetPassword }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setResetId(null);
      setResetPassword('');
      showToast(data.message || 'Personel şifresi güncellendi.');
    } else {
      showToast(data.error || 'Şifre güncellenemedi.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <form onSubmit={addStaff} className="rounded-2xl bg-[#EFE8DC]/85 p-5">
        <div className="flex items-center gap-2">
          <UserPlus className="h-4 w-4 text-[#795548]" />
          <h2 className="text-sm font-semibold text-[#3B2418]">Yeni Personel Hesabı</h2>
        </div>
        <p className="mt-1 text-xs text-[#5C5149]">
          Personel hesapları, /personel adresindeki ayrı Personel Paneli'ne kendi kullanıcı adı ve
          şifreleriyle giriş yapar. Personel panelinde yalnızca Siparişler ve Rezervasyonlar
          bölümleri görüntülenir.
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label htmlFor="staff-username" className="block text-xs font-medium text-[#3B2418]">
              Kullanıcı Adı
            </label>
            <input
              id="staff-username"
              required
              minLength={3}
              maxLength={40}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="orn. ayse.kaya"
              autoComplete="off"
              className="mt-1.5 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="staff-name" className="block text-xs font-medium text-[#3B2418]">
              Ad Soyad
            </label>
            <input
              id="staff-name"
              required
              minLength={2}
              maxLength={80}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Ayşe Kaya"
              autoComplete="off"
              className="mt-1.5 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="staff-password" className="block text-xs font-medium text-[#3B2418]">
              Şifre (en az 6 karakter)
            </label>
            <input
              id="staff-password"
              type="password"
              required
              minLength={6}
              maxLength={100}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoComplete="new-password"
              className="mt-1.5 h-10 w-full rounded-xl border border-[#E8DCCB] bg-white px-3.5 text-sm"
            />
          </div>
        </div>

        {formError && <p className="mt-3 text-sm text-red-700">{formError}</p>}

        <button
          type="submit"
          disabled={submitting}
          className="mt-4 h-10 rounded-xl bg-[#3B2418] px-5 text-sm font-medium text-[#F7F3EC] hover:bg-[#795548] disabled:opacity-50"
        >
          {submitting ? 'Oluşturuluyor...' : 'Personel Ekle'}
        </button>
      </form>

      <div className="overflow-x-auto rounded-2xl bg-[#EFE8DC]/80 p-5">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E8DCCB] text-xs text-[#795548]">
            <tr>
              <th className="py-2 pr-3 font-medium">Personel</th>
              <th className="py-2 pr-3 font-medium">Kullanıcı Adı</th>
              <th className="py-2 pr-3 font-medium">Son Giriş</th>
              <th className="py-2 text-right font-medium">İşlem</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E8DCCB]/70">
            {rows.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-6 text-center text-sm text-[#5C5149]">
                  Henüz personel hesabı eklenmemiş.
                </td>
              </tr>
            ) : (
              rows.map((member) => (
                <tr key={member.id}>
                  <td className="py-3 pr-3">
                    <p className="font-medium text-[#3B2418]">{member.fullName}</p>
                    {resetId === member.id && (
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <input
                          type="password"
                          value={resetPassword}
                          onChange={(e) => setResetPassword(e.target.value)}
                          placeholder="Yeni şifre (en az 6 karakter)"
                          minLength={6}
                          className="h-9 w-56 rounded-xl border border-[#E8DCCB] bg-white px-3 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => void saveReset(member.id)}
                          className="h-9 rounded-xl bg-[#3B2418] px-3 text-xs font-medium text-[#F7F3EC] hover:bg-[#795548]"
                        >
                          Kaydet
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setResetId(null);
                            setResetPassword('');
                          }}
                          className="text-xs text-[#795548] underline"
                        >
                          Vazgeç
                        </button>
                      </div>
                    )}
                  </td>
                  <td className="py-3 pr-3 text-[#5C5149]">{member.username}</td>
                  <td className="py-3 pr-3 text-xs text-[#5C5149] tabular-nums">
                    {member.lastLoginAt
                      ? new Date(member.lastLoginAt).toLocaleString('tr-TR')
                      : 'Henüz giriş yapılmadı'}
                  </td>
                  <td className="py-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setResetId(resetId === member.id ? null : member.id);
                          setResetPassword('');
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#3B2418]/25 px-2.5 py-1 text-xs text-[#3B2418] hover:bg-[#E8DCCB]"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Şifre Sıfırla
                      </button>
                      <button
                        type="button"
                        onClick={() => void removeStaff(member)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-300 px-2.5 py-1 text-xs text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Sil
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
