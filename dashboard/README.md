# Agent Orchestrator — Web (`dashboard/`)

Next.js 16 (App Router + Turbopack), Tailwind CSS v4, Magic UI, `motion`, React Toolkit, `axios`, SSE và Socket.IO.

## Quy tắc bắt buộc

- **API Route che BE (`src/app/api/**`):** Mọi request đều đi qua Next.js API Route; không gọi thẳng BE URL hay lộ secret/token ở client.
- **Fetching bằng `axios`:** Client/thunk dùng instance `axios` trỏ vào `/api/**` (không gọi trực tiếp BE).
- **React Toolkit:** Quản lý state auth, terminal, health và real-time bằng `configureStore` + `createSlice` / `createAsyncThunk`.
- **`motion`:** Dùng `motion/react` (`motion.div`, `AnimatePresence`) cho chuyển trạng thái khóa/mở terminal và hiệu ứng UI.
- **SSE & Socket.IO với BE:** Nhận stream/sự kiện thời gian thực từ BE (qua proxy/auth boundary của app), có trạng thái kết nối và cleanup khi unmount.

## Chạy nhanh

```bash
cd ~/workspaces/dashboard
npm install
npx next typegen && npx tsc --noEmit && npm run lint
npm run dev -- -H 0.0.0.0 -p 3001

```
