import { useState } from 'react';
import type { FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button, ErrorNotice, Field, Heading, Panel, useNotices } from '../components/ui';
import { api, message } from '../services/api';
import { useWorkspace } from '../stores/workspace';
import type { SavedSquad, User } from '../types';

export default function Account() {
  const [register, setRegister] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const user = useWorkspace((state) => state.user);
  const navigate = useNavigate();
  const toast = useNotices((state) => state.trigger);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    setError(''); setLoading(true);
    try {
      const user = await api<User>(register ? '/auth/register' : '/auth/login', { method: 'POST', body: data });
      useWorkspace.getState().setUser(user);
      if (!register) {
        const teams = await api<SavedSquad[]>('/squads');
        if (teams[0]) await useWorkspace.getState().load(teams[0]);
      }
      toast(register ? 'Đã tạo tài khoản.' : 'Đã đăng nhập.');
      navigate('/teams');
    } catch (error) { setError(message(error)); } finally { setLoading(false); }
  }
  return <div className="narrow-page"><Heading title={register ? 'Tạo tài khoản' : 'Đăng nhập'}>Lưu đội hình, chiến thuật và lịch sử thi đấu vào tài khoản.</Heading>
    {user ? <Panel><p>Bạn đang đăng nhập với tên {user.display_name}.</p><Link className="button button--primary" to="/teams">Mở đội hình của tôi</Link></Panel>
      : <Panel><form className="stack" onSubmit={(event) => void submit(event)}>
        {register && <Field label="Tên hiển thị"><input name="display_name" autoComplete="nickname" maxLength={60} required /></Field>}
        <Field label="Email"><input name="email" type="email" autoComplete="email" maxLength={240} required /></Field>
        <Field label="Mật khẩu"><input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={10} maxLength={256} required /></Field>
        {error && <ErrorNotice error={error} />}
        <Button type="submit" variant="primary" disabled={loading}>{loading ? 'Đang xử lý…' : register ? 'Tạo tài khoản' : 'Đăng nhập'}</Button>
        <Button onClick={() => { setRegister(!register); setError(''); }} variant="quiet">{register ? 'Đã có tài khoản? Đăng nhập' : 'Chưa có tài khoản? Đăng ký'}</Button>
      </form></Panel>}
  </div>;
}
