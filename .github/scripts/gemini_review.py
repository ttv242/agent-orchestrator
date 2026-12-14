import json
import os
import urllib.error
import urllib.request

api_key = os.environ.get("GEMINI_API_KEY", "").strip()
if not api_key:
    with open("review_output.md", "w", encoding="utf-8") as f:
        f.write("> ⚠️ Chưa cấu hình secret `GEMINI_API_KEY` trong repository settings.")
    raise SystemExit(0)

stat = open("diff_stat.txt", encoding="utf-8", errors="ignore").read()
diff = open("changes_truncated.diff", encoding="utf-8", errors="ignore").read()

prompt = (
    "Bạn là senior code & infrastructure reviewer cho repo agent-orchestrator "
    "(5-layer AI stack: Nginx, LiteLLM gateway, NestJS orchestrator, RabbitMQ, Redis, MongoDB, Docker Compose).\n"
    "Hãy đánh giá ngắn gọn, thực tế bằng tiếng Việt theo 4 mục:\n"
    "1. Tổng quan thay đổi & rủi ro\n"
    "2. Lỗi logic / Bug / Edge case\n"
    "3. Bảo mật & Secret / Config\n"
    "4. Đề xuất cải thiện cụ thể\n\n"
    f"Diff stat:\n{stat}\n\nCode diff:\n{diff}"
)

models = ["gemini-3.5-flash-lite"]
payload = {
    "contents": [{"parts": [{"text": prompt}]}],
    "generationConfig": {"temperature": 0.2},
}

data = None
last_err = None
for model in models:
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        break
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="ignore")
        last_err = f"HTTP {e.code} ({model}): {body}"
        if e.code == 404:
            continue
        raise RuntimeError(last_err) from e

if data is None:
    raise RuntimeError(last_err or "Không gọi được model Gemini nào.")

text = "".join(
    part.get("text", "")
    for cand in data.get("candidates", [])
    for part in cand.get("content", {}).get("parts", [])
)

with open("review_output.md", "w", encoding="utf-8") as f:
    f.write(text.strip() or "Gemini không trả về nội dung đánh giá.")
