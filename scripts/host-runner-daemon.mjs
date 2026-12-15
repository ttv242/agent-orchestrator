import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const PORT = Number(process.env.HOST_RUNNER_PORT || 3099);
const HOST = process.env.HOST_RUNNER_HOST || '0.0.0.0';
const WORKSPACE_ROOT = path.resolve(process.env.PROJECT_SCAN_ROOT || '/root/workspaces');
const RUNNER_SCRIPT = path.join(WORKSPACE_ROOT, 'scripts', 'ai-plan-runner.mjs');
const JOBS_DIR = '/tmp/ai-plan-jobs';

fs.mkdirSync(JOBS_DIR, { recursive: true });
const jobs = new Map();

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk.toString('utf8');
      if (raw.length > 5 * 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
  });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);

  if (req.method === 'GET' && url.pathname === '/health') {
    return sendJson(res, 200, { ok: true, workspaceRoot: WORKSPACE_ROOT });
  }

  if (req.method === 'POST' && url.pathname === '/jobs') {
    try {
      const input = await readJsonBody(req);
      const plan = input?.plan;
      if (!plan || typeof plan !== 'object' || typeof plan.branchName !== 'string') {
        return sendJson(res, 400, {
          error: 'Thiếu dữ liệu plan hợp lệ (cần branchName và targetFiles).',
        });
      }

      const jobId = randomUUID().slice(0, 8);
      const planFile = path.join(JOBS_DIR, `plan-${jobId}.json`);
      fs.writeFileSync(planFile, JSON.stringify(plan, null, 2), 'utf8');

      const job = {
        jobId,
        status: 'running',
        branchName: String(plan.branchName),
        requestedBy: String(input?.requestedBy || 'unknown-super-admin'),
        startedAt: new Date().toISOString(),
        logTail: [`Started host runner for branch ${String(plan.branchName)} (job ${jobId})`],
      };
      jobs.set(jobId, job);

      const child = spawn(process.execPath, [RUNNER_SCRIPT, planFile], {
        cwd: WORKSPACE_ROOT,
        env: {
          ...process.env,
          PROJECT_SCAN_ROOT: WORKSPACE_ROOT,
          AI_RUNNER_AUTO_PUSH: input?.autoPush ? '1' : '0',
          AI_RUNNER_AUTO_DEPLOY: input?.autoDeploy ? '1' : '0',
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      });

      const appendLines = (chunk) => {
        const lines = chunk.toString('utf8').split(/\r?\n/).filter(Boolean);
        job.logTail = [...job.logTail, ...lines].slice(-80);
      };

      child.stdout?.on('data', appendLines);
      child.stderr?.on('data', appendLines);

      child.on('close', (code) => {
        job.exitCode = code;
        job.finishedAt = new Date().toISOString();
        if (code === 0) {
          job.status = 'succeeded';
        } else {
          job.status = 'failed';
          job.error = job.logTail.slice(-5).join(' | ') || `Runner exited with code ${code}`;
        }
      });

      return sendJson(res, 201, job);
    } catch (err) {
      return sendJson(res, 500, {
        error: err instanceof Error ? err.message : 'Host runner error',
      });
    }
  }

  const jobMatch = url.pathname.match(/^\/jobs\/([a-zA-Z0-9_-]+)$/);
  if (req.method === 'GET' && jobMatch) {
    const jobId = jobMatch[1];
    const job = jobs.get(jobId);
    if (!job) {
      return sendJson(res, 404, { error: `Không tìm thấy job thực thi: ${jobId}` });
    }
    return sendJson(res, 200, job);
  }

  return sendJson(res, 404, { error: 'Not found' });
});

server.listen(PORT, HOST, () => {
  console.log(`Host AI plan runner listening on http://${HOST}:${PORT}`);
});
