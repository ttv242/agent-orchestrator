'use client';

import { useEffect, useState } from 'react';

export default function PendingApprovalPage() {
  const [message, setMessage] = useState(
    'Đang gửi yêu cầu tới Super Admin... Vui lòng giữ nguyên màn hình, bạn không cần làm gì.',
  );

  useEffect(() => {
    let active = true;

    const pollStatus = async () => {
      try {
        const res = await fetch('/api/auth/approval/status', { cache: 'no-store' });
        if (!active) return;

        if (res.status === 404) {
          window.location.replace('/?authError=missing_ticket');
          return;
        }

        const data = await res.json();
        if (!active) return;

        if (data.status === 'approved' && data.redirectTo) {
          setMessage('Super Admin đã chấp nhận! Đang tự động đưa bạn vào Dashboard...');
          window.location.replace(data.redirectTo);
          return;
        }

        if (data.status === 'blacklisted' || data.status === 'expired') {
          setMessage('Yêu cầu không được chấp nhận. Đang chuyển hướng...');
          window.location.replace(data.redirectTo || '/?authError=blacklisted');
          return;
        }

        setMessage(
          'Đang đợi Super Admin phê duyệt qua email... Bạn không cần thao tác gì, hệ thống sẽ tự chuyển trang ngay khi có phản hồi.',
        );
      } catch {
        // retry on next tick
      }
    };

    pollStatus();
    const timer = setInterval(pollStatus, 2000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
      <div className="max-w-md w-full rounded-2xl border border-slate-800 bg-slate-900/90 p-8 text-center shadow-2xl">
        <div className="mx-auto mb-5 h-12 w-12 rounded-full border-4 border-sky-400/30 border-t-sky-400 animate-spin" />
        <h1 className="text-xl font-semibold tracking-tight">Đang chờ Super Admin phê duyệt</h1>
        <p className="mt-3 text-sm text-slate-300 leading-relaxed">{message}</p>
        <p className="mt-5 text-xs text-slate-500">
          Trạng thái tự động đồng bộ mỗi 2 giây • Không cần tải lại trang
        </p>
      </div>
    </main>
  );
}
