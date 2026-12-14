import json
import os
import urllib.error
import urllib.request

api_key = os.environ.get("GEMINI_API_KEY", "").strip()
if not api_key:
    with open("review_output.md", "w", encoding="utf-8") as f:
        f.write("> ⚠️ Chưa cấu hình secret `GEMINI_API_KEY` trong repository settings.")
    raise SystemExit(0)

exclude_dirs = {
    ".git",
    ".github",
    "node_modules",
    "__pycache__",
    ".venv",
    "venv",
    "dist",
    "build",
    "data",
    ".next",
    "storage",
}

allowed_exts = {
    ".py",
    ".sh",
    ".js",
    ".ts",
    ".jsx",
    ".tsx",
    ".json",
    ".yml",
    ".yaml",
    ".toml",
    ".env-example",
    ".env.example",
    ".md",
}

allowed_exact_names = {
    "Dockerfile",
    "docker-compose.yml",
    "docker-compose.yaml",
    ".env.example",
    ".env-example",
}

max_total_chars = 120_000
chunks = []
total_chars = 0
scanned_files = []
truncated = False

for root, dirs, files in os.walk(".", topdown=True):
    dirs[:] = sorted(d for d in dirs if d not in exclude_dirs)
    for fname in sorted(files):
        fpath = os.path.normpath(os.path.join(root, fname))
        _, ext = os.path.splitext(fname)
        ext = ext.lower()

        if fname not in allowed_exact_names and ext not in allowed_exts:
            continue

        # Tránh tự đọc file output sinh ra trong quá trình chạy
        if fpath in {"review_output.md", "diff_stat.txt", "changes_truncated.diff"}:
            continue

        try:
            with open(fpath, "r", encoding="utf-8", errors="ignore") as f:
                content = f.read()
        except OSError:
            continue

        if not content.strip():
            continue

        block = f"\n--- FILE: {fpath} ---\n{content}"
        if total_chars + len(block) > max_total_chars:
            remain = max_total_chars - total_chars
            if remain > 200:
                chunks.append(block[:remain] + "\n... [TRUNCATED DUE TO CHAR LIMIT]")
                scanned_files.append(fpath)
                total_chars = max_total_chars
            truncated = True
            break

        chunks.append(block)
        scanned_files.append(fpath)
        total_chars += len(block)

    if truncated:
        break

repo_dump = "".join(chunks)

prompt = (
    "Bạn là senior code & infrastructure reviewer cho repo agent-orchestrator "
    "(5-layer AI stack: Nginx, LiteLLM gateway, NestJS orchestrator, RabbitMQ, Redis, MongoDB, Docker Compose).\n"
    "Hãy đánh giá toàn bộ mã nguồn và cấu hình repository dưới đây một cách ngắn gọn, thực tế bằng tiếng Việt theo 4 mục:\n"
    "1. Tổng quan kiến trúc & rủi ro\n"
    "2. Lỗi logic / Bug / Edge case\n"
    "3. Bảo mật & Secret / Config\n"
    "4. Đề xuất cải thiện cụ thể\n\n"
    f"Danh sách file đã quét ({len(scanned_files)} file, truncated={truncated}):\n"
    f"{', '.join(scanned_files)}\n\n"
    f"Nội dung repository:\n{repo_dump}"
)

models = ["gemini-3.5-flash-lite", "gemini-2.5-flash"]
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
        with urllib.request.urlopen(req, timeout=90) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        break
    except urllib.error.HTTPError as e:
        body = e.read().decode("utf-8", errors="ignore")[:500]
        last_err = f"HTTP {e.code} (model={model}): {body}"
        if e.code in (404, 429, 500, 502, 503):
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
