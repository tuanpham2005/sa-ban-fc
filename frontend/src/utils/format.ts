import type { Mode } from '../types';

export const modeLabels: Record<Mode, string> = { manager: 'GLXH', manual: '1vs1' };
export const statusLabels = { demo: 'Dữ liệu demo', unverified: 'Chưa xác minh', verified: 'Đã xác minh', empty: 'Chưa có dữ liệu' };
export const fitLabels: Record<string, string> = { primary: 'Đúng vị trí', secondary: 'Vị trí phụ', adjacent: 'Vị trí gần', mismatch: 'Lệch vị trí', incompatible: 'Không phù hợp' };
export const footLabels: Record<string, string> = { left: 'Trái', right: 'Phải', both: 'Hai chân 5/5' };
export const componentLabels: Record<string, string> = {
  player_quality: 'Chất lượng cầu thủ', tactical_compatibility: 'Tương thích chiến thuật', team_balance: 'Cân bằng đội hình',
  player_synergy: 'Phối hợp tuyến', meta_compatibility: 'Tương thích meta', team_color: 'Team Color',
};
const number = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'UTC' });
export const value = (input: number | null | undefined, suffix = '') => input == null ? '—' : `${number.format(input)}${suffix}`;
export const shortBp = (amount: number | null | undefined) => amount == null ? '—' : amount >= 1e12 ? `${value(amount / 1e12)} nghìn tỷ` : amount >= 1e9 ? `${value(amount / 1e9)} tỷ` : value(amount);
export const day = (input: string) => date.format(new Date(input));
export const localToday = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date());
export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(-2).map((word) => word[0]).join('').toLocaleUpperCase('vi');
export const lastName = (name: string) => name.trim().split(/\s+/).at(-1) || name;

export function downloadJson(filename: string, input: unknown) {
  const blob = new Blob([JSON.stringify(input, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
