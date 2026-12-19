'use client';

import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { AdminShell } from '@/components/admin/admin-shell';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PasswordInput } from '@/components/ui/password-input';
import { apiRequest, ApiError } from '@/lib/api-client';

export default function AdminUsersAndRbacPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    roleId: '',
    department: '',
  });

  const { data: admins } = useQuery({
    queryKey: ['admin-users-list'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: string;
          isActive: boolean;
          department?: string | null;
          user: { fullName: string; email: string };
          role: { id: string; name: string };
        }>
      >('/admin/users'),
  });

  const { data: roles } = useQuery({
    queryKey: ['admin-roles-list'],
    queryFn: () =>
      apiRequest<
        Array<{
          id: string;
          name: string;
          slug: string;
          rolePermissions: Array<{ permission: { key: string } }>;
          _count: { adminUsers: number };
        }>
      >('/admin/roles'),
  });

  const createAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/admin/users', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      setForm({ fullName: '', email: '', password: '', roleId: '', department: '' });
      toast.success('Admin user created with MFA enabled');
      queryClient.invalidateQueries({ queryKey: ['admin-users-list'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to create admin user');
    }
  };

  const toggleActive = async (id: string, isActive: boolean) => {
    await apiRequest(`/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive: !isActive }),
    });
    queryClient.invalidateQueries({ queryKey: ['admin-users-list'] });
    toast.success('Admin access updated');
  };

  return (
    <AdminShell title="Admin Users & RBAC Permissions">
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="h-fit">
          <CardHeader>
            <CardTitle className="text-base">Provision Admin User</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={createAdmin} className="space-y-3">
              <Input
                placeholder="Full Name"
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                required
              />
              <Input
                type="email"
                placeholder="Admin Email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
              />
              <PasswordInput
                placeholder="Initial Strong Password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />
              <select
                value={form.roleId}
                onChange={(e) => setForm({ ...form, roleId: e.target.value })}
                required
                className="h-10 w-full rounded-lg border border-input bg-card px-3 text-sm"
              >
                <option value="">Assign RBAC Role</option>
                {(roles ?? []).map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
              <Input
                placeholder="Department (e.g. Catalog, Operations)"
                value={form.department}
                onChange={(e) => setForm({ ...form, department: e.target.value })}
              />
              <Button type="submit" variant="accent" className="w-full">
                <Plus className="h-4 w-4" /> Create Admin
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Active Administrators</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {(admins ?? []).map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <p className="font-semibold">{a.user.fullName}</p>
                    <p className="text-xs text-muted-foreground">
                      {a.user.email} • Role: <strong>{a.role.name}</strong>
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={a.isActive ? 'success' : 'danger'}>
                      {a.isActive ? 'Active' : 'Disabled'}
                    </Badge>
                    <Button size="sm" variant="outline" onClick={() => toggleActive(a.id, a.isActive)}>
                      {a.isActive ? 'Disable' : 'Enable'}
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Least-Privilege Roles Matrix</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {(roles ?? []).map((r) => (
                <div key={r.id} className="rounded-lg border p-3">
                  <div className="flex justify-between">
                    <span className="font-semibold">{r.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {r.rolePermissions.length} permissions • {r._count.adminUsers} users
                    </span>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {r.rolePermissions.map((rp) => (
                      <Badge key={rp.permission.key} variant="outline" className="font-mono text-[10px]">
                        {rp.permission.key}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminShell>
  );
}
