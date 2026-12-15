import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const WORKSPACE_ROOT = path.resolve(process.env.PROJECT_SCAN_ROOT || '/root/workspaces');
const LITELLM_URL = (process.env.LITELLM_BASE_URL || 'http://127.0.0.1:4000').replace(/\/+$/, '');
const LITELLM_KEY = (process.env.LITELLM_MASTER_KEY || '').trim();
const AI_MODEL = (process.env.PROJECT_SCAN_AI_MODEL || 'smart-llm').trim();
const MAX_REPAIR_ATTEMPTS = Number(process.env.AI_RUNNER_MAX_REPAIRS || 2);
const AUTO_DEPLOY = process.env.AI_RUNNER_AUTO_DEPLOY === '1';
const AUTO_PUSH = process.env.AI_RUNNER_AUTO_PUSH === '1';

const BLOCKED_PREFIXES = ['.git/', 'node_modules/', 'layer-4-data/', 'layer-3-queue/'];
const BLOCKED_FILES = [
  '.env',
  '.env.local',
  'agent-orchestrator/.env',
  'dashboard/.env.local',
];

// Smoke test validation targetFile handling on host runner
function run(cmd, cwd = WORKSPACE_ROOT, allowFail = false) {
  try {
    const out = execSync(cmd, {
      cwd,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
      maxBuffer: 10 * 1024 * 1024,
    });
    return { ok: true, output: out, error: '' };
  } catch (err) {
    const stderr = err?.stderr ? String(err.stderr) : '';
    const stdout = err?.stdout ? String(err.stdout) : '';
    const msg = `${stdout}\n${stderr}`.trim() || (err instanceof Error ? err.message : String(err));
    if (!allowFail) {
      throw new Error(`Command failed (${cmd}):\n${msg}`);
    }
    return { ok: false, output: stdout, error: msg };
  }
}

function assertSafeTargetFile(relPath) {
  const clean = String(relPath || '').replace(/\\/g, '/').replace(/^\/+/, '');
  if (!clean || clean.includes('..')) {
    throw new Error(`Unsafe target path rejected: ${relPath}`);
  }
  if (BLOCKED_FILES.includes(clean) || /^\.env(\..+)?$/i.test(path.basename(clean))) {
    throw new Error(`Sensitive env file blocked from AI edit: ${clean}`);
  }
  if (BLOCKED_PREFIXES.some((prefix) => clean.startsWith(prefix))) {
    throw new Error(`Protected directory blocked from AI edit: ${clean}`);
  }
  const absPath = path.resolve(WORKSPACE_ROOT, clean);
  if (!absPath.startsWith(WORKSPACE_ROOT + path.sep)) {
    throw new Error(`Path escapes workspace root: ${clean}`);
  }
  if (!fs.existsSync(absPath) || !fs.statSync(absPath).isFile()) {
    throw new Error(`Target file does not exist: ${clean}`);
  }
  return { clean, absPath };
}

function assertAiBranch(branchName) {
  const normalized = String(branchName || '').trim();
  if (!/^(?:ai|feat)\/[a-z0-9][a-z0-9-]{1,48}$/.test(normalized)) {
    throw new Error(`Invalid branch name (expected ai/<name>): ${normalized}`);
  }
  return normalized;
}

async function callLlmForEdits(plan, fileSnapshots, previousError = '') {
  const headers = { 'Content-Type': 'application/json' };
  if (LITELLM_KEY) {
    headers.Authorization = `Bearer ${LITELLM_KEY}`;
  }

  const prompt = [
    'You are an autonomous software engineer executing a validated AI plan.',
    'Return ONLY valid JSON matching: {"commitMessage": string, "files": [{"path": string, "content": string}]}',
    'Rules:',
    '- Only modify paths listed in allowedFiles.',
    '- Provide complete file contents for every file you update.',
    '- Keep changes minimal, type-safe, and aligned with the plan steps.',
    previousError ? `\nPrevious verification error to fix:\n${previousError.slice(0, 4000)}` : '',
    '\nPlan:',
    JSON.stringify({
      branchName: plan.branchName,
      goal: plan.goal,
      summary: plan.summary,
      steps: plan.steps,
      verificationChecks: plan.verificationChecks,
      allowedFiles: fileSnapshots.map((f) => f.path),
    }),
    '\nCurrent Files:',
    JSON.stringify(fileSnapshots),
  ].join('\n');

  const res = await fetch(`${LITELLM_URL}/v1/chat/completions`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      model: AI_MODEL,
      messages: [
        { role: 'system', content: 'Output strict JSON only. No markdown fences.' },
        { role: 'user', content: prompt },
      ],
    }),
    signal: AbortSignal.timeout(60000),
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`LiteLLM edit request failed (${res.status}): ${body.slice(0, 400)}`);
  }

  const data = await res.json();
  const raw = (data?.choices?.[0]?.message?.content || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  return JSON.parse(raw);
}

function runVerificationChecks() {
  const orchBuild = run('npm run build', path.join(WORKSPACE_ROOT, 'agent-orchestrator'), true);
  if (!orchBuild.ok) {
    return { ok: false, log: `agent-orchestrator build failed:\n${orchBuild.error}` };
  }
  const dashBuild = run('npm run build', path.join(WORKSPACE_ROOT, 'dashboard'), true);
  if (!dashBuild.ok) {
    return { ok: false, log: `dashboard build failed:\n${dashBuild.error}` };
  }
  return { ok: true, log: 'agent-orchestrator and dashboard builds succeeded.' };
}

function deployServices() {
  run('docker compose up -d --build orchestrator', WORKSPACE_ROOT);
  const orchIpOut = run(
    "docker inspect -f '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}' workspaces-orchestrator-1",
    WORKSPACE_ROOT,
  ).output.trim();
  const orchIp = orchIpOut.split(/\s+/).filter(Boolean).pop() || orchIpOut.split(/\s+/)[0];
  if (orchIp) {
    const envPath = path.join(WORKSPACE_ROOT, 'dashboard', '.env.local');
    const existing = fs.existsSync(envPath) ? fs.readFileSync(envPath, 'utf8') : '';
    const filtered = existing
      .split(/\r?\n/)
      .filter((line) => !line.startsWith('ORCHESTRATOR_INTERNAL_URL='));
    filtered.push(`ORCHESTRATOR_INTERNAL_URL=http://${orchIp}:3000`);
    fs.writeFileSync(envPath, `${filtered.filter(Boolean).join('\n')}\n`, 'utf8');
  }
  run('fuser -k 3001/tcp 2>/dev/null || true', WORKSPACE_ROOT, true);
  run(
    'nohup env PORT=3001 npm run start > /tmp/dashboard_3001.log 2>&1 < /dev/null &',
    path.join(WORKSPACE_ROOT, 'dashboard'),
  );
}

async function sendNotification(payload) {
  const webhookUrl = (process.env.AI_RUNNER_NOTIFY_WEBHOOK_URL || '').trim();
  const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chatId = (process.env.TELEGRAM_CHAT_ID || '').trim();

  if (webhookUrl) {
    await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(10000),
    }).catch(() => {});
  }

  if (botToken && chatId) {
    const text = [
      `AI Plan Runner: ${payload.status}`,
      `Branch: ${payload.branchName}`,
      `Commit: ${payload.commitHash || 'none'}`,
      `Summary: ${payload.message}`,
    ].join('\n');
    await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: AbortSignal.timeout(10000),
    }).catch(() => {});
  }
}

async function main() {
  const planFileArg = process.argv[2];
  if (!planFileArg) {
    throw new Error('Usage: node scripts/ai-plan-runner.mjs <path-to-plan.json>');
  }

  const plan = JSON.parse(fs.readFileSync(path.resolve(planFileArg), 'utf8'));
  const branchName = assertAiBranch(plan.branchName);
  const safeTargets = (plan.targetFiles || []).map(assertSafeTargetFile);

  if (safeTargets.length === 0) {
    throw new Error('Plan has no valid targetFiles to edit.');
  }

  run(`git checkout -B ${branchName}`, WORKSPACE_ROOT);

  let previousError = '';
  const prefix = branchName.startsWith('feat/') ? 'feat' : 'ai';
    const slug = branchName.replace(/^(?:ai|feat)\//, '');
    let commitMessage = `${prefix}(${slug}): apply AI execution plan`;
  let verified = false;

  for (let attempt = 0; attempt <= MAX_REPAIR_ATTEMPTS; attempt++) {
    const snapshots = safeTargets.map(({ clean, absPath }) => ({
      path: clean,
      content: fs.readFileSync(absPath, 'utf8'),
    }));

    const editPlan = await callLlmForEdits(plan, snapshots, previousError);
    if (editPlan.commitMessage && typeof editPlan.commitMessage === 'string') {
      commitMessage = editPlan.commitMessage.trim().slice(0, 100);
    }

    for (const fileEdit of editPlan.files || []) {
      const { absPath } = assertSafeTargetFile(fileEdit.path);
      if (typeof fileEdit.content === 'string') {
        fs.writeFileSync(absPath, fileEdit.content, 'utf8');
      }
    }

    const check = runVerificationChecks();
    if (check.ok) {
      verified = true;
      break;
    }
    previousError = check.log;
  }

  if (!verified) {
    await sendNotification({
      status: 'FAILED',
      branchName,
      message: `Verification failed after ${MAX_REPAIR_ATTEMPTS + 1} attempts:\n${previousError.slice(0, 1000)}`,
    });
    throw new Error(`Verification failed:\n${previousError}`);
  }

  if (AUTO_DEPLOY) {
    deployServices();
  }

  let commitHash = '';
  if (AUTO_PUSH) {
    const addPaths = safeTargets.map((t) => `"${t.clean}"`).join(' ');
    run(`git add ${addPaths}`, WORKSPACE_ROOT);
    run(`git commit -m "${commitMessage.replace(/"/g, '\\"')}"`, WORKSPACE_ROOT);
    commitHash = run('git rev-parse --short HEAD', WORKSPACE_ROOT).output.trim();
    run(`git push -u origin ${branchName}`, WORKSPACE_ROOT);
  }

  const summaryPayload = {
    status: 'SUCCESS',
    branchName,
    commitHash,
    deployed: AUTO_DEPLOY,
    pushed: AUTO_PUSH,
    filesEdited: safeTargets.map((t) => t.clean),
    message: plan.summary || 'AI execution plan completed.',
  };

  await sendNotification(summaryPayload);
  console.log(JSON.stringify(summaryPayload, null, 2));
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
