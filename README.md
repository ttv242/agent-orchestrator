# Agent Orchestrator (5-Layer AI Stack)

Bo khung ha tang va dich vu dieu phoi AI 5 tang chay tren Docker Compose, voi NestJS (`agent-orchestrator`) lam orchestrator trung tam phia sau reverse proxy Nginx (`8080` -> `layer-2-orchestrator:3000`).

## Thanh phan chinh

- **Nginx (`nginx/default.conf`):** Reverse proxy tren cong `8080` tro ve `layer-2-orchestrator:3000`.
- **Layer 1 Gateway (`layer-1-gateway/config.yaml`):** Cau hinh LiteLLM qua bien moi truong (`GEMINI_API_KEY_1`, `GEMINI_API_KEY_2`, ...).
- **Layer 2 Orchestrator (`agent-orchestrator/`):** Ung dung NestJS chay `node dist/main` tren cong `3000`.
- **Layer 3 Queue & Cache:** RabbitMQ va Redis (du lieu runtime bi loai tru trong `.gitignore`).
- **Layer 4 Data:** MongoDB (du lieu runtime bi loai tru trong `.gitignore`).
- **Layer 5 Sandbox:** Tang thuc thi co lap mo rong.

## Khoi chay nhanh

```bash
cp .env.example .env
docker compose up -d
curl -i -s [http://127.0.0.1:8080/health](http://127.0.0.1:8080/health)
```
