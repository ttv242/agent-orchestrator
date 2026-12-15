import {
  BadGatewayException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { spawn } from 'child_process';
import { randomUUID } from 'crypto';

export interface LayerScanReport {
  layer: string;
  path: string;
  exists: boolean;
  fileCount: number;
  lineCount: number;
  extensions: Record<string, number>;
  sampleFiles: string[];
  keyFindings: string[];
}

export interface ProjectCodeStats {
  totalLines: number;
  byExtension: Record<string, number>;
  byLayerLines: Record<string, number>;
  symbols: {
    nestControllers: string[];
    nestProviders: string[];
    httpRoutes: string[];
    nextRoutes: string[];
    uiComponents: string[];
  };
  envKeys: string[];
  staticFindings: string[];
}

export interface FullProjectScanResult {
  scannedAt: string;
  requestedBy: string;
  role: string;
  workspaceRoot: string;
  totalFilesScanned: number;
  stats: ProjectCodeStats;
  layers: LayerScanReport[];
  contextSummary: {
    hasGateway: boolean;
    hasOrchestratorLayer: boolean;
    hasQueueLayer: boolean;
    hasDataLayer: boolean;
    hasSandboxLayer: boolean;
    hasBackendNest: boolean;
    hasFrontendNext: boolean;
    hasLiteLlm: boolean;
    hasNginx: boolean;
    analysisNotes: string[];
    recommendations: string[];
  };
  cached?: boolean;
}

export interface AiReviewFinding {
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  category: string;
  file?: string;
  detail: string;
  action: string;
}

export interface ProjectAiReviewResult {
  reviewedAt: string;
  requestedBy: string;
  role: string;
  model: string;
  summary: string;
  findings: AiReviewFinding[];
  architectureTakeaways: string[];
}

export interface AiPlanStep {
  order: number;
  title: string;
  targetFiles: string[];
  description: string;
}

export interface ProjectAiPlanResult {
  plannedAt: string;
  requestedBy: string;
  role: string;
  model: string;
  branchName: string;
  baseBranch: string;
  goal: string;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  summary: string;
  targetFiles: string[];
  steps: AiPlanStep[];
  verificationChecks: string[];
  executionOptions: {
    autoPush: boolean;
    autoDeploy: boolean;
  };
}

function normalizeAiBranch(raw: unknown): string {
  const cleaned = String(raw || '')
    .toLowerCase()
    .replace(/^(?:ai|feat)\//, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 44)
    .replace(/-+$/g, '');
  const slug = cleaned.length >= 2 ? cleaned : 'auto-plan';
  return `ai/${slug}`;
}

const IGNORED_DIRS = new Set([
  'node_modules',
  '.next',
  'dist',
  '.git',
  'coverage',
  '.turbo',
]);

const SENSITIVE_OR_BINARY_PATTERNS = [
  /^\.env(\..+)?$/i,
  /\.(wt|bson|rdb|aof|manifest|lock|png|jpg|jpeg|webp|gif|ico|woff2?|ttf|eot|pdf|zip|tar|gz)$/i,
  /^WiredTiger/i,
];

const TEXT_EXTENSIONS = new Set([
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.mjs',
  '.cjs',
  '.json',
  '.yml',
  '.yaml',
  '.sh',
  '.md',
  '.conf',
  '.sql',
  '.env.example',
]);

const MAX_READ_BYTES = 120 * 1024;
const MAX_SNIPPET_LINES = 140;

export interface AiExecutionJob {
  jobId: string;
  status: 'running' | 'succeeded' | 'failed';
  branchName: string;
  requestedBy: string;
  startedAt: string;
  finishedAt?: string;
  exitCode?: number | null;
  logTail: string[];
  error?: string;
}

const executionJobs = new Map<string, AiExecutionJob>();

export interface AiTaskProgressState {
  taskId: string;
  kind: "ai-review" | "ai-plan";
  status: "running" | "completed" | "failed";
  progress: number;
  currentStep: string;
  updatedAt: string;
  error?: string;
}

const aiTaskProgressMap = new Map<string, AiTaskProgressState>();

@Injectable()
export class ProjectScanService {
  private readonly workspaceRoot = (() => {
    const candidates = [
      process.env.PROJECT_SCAN_ROOT,
      '/workspace',
      '/root/workspaces',
      path.resolve(process.cwd(), '..'),
    ].filter((p) => Boolean(p && String(p).trim()));

    for (const c of candidates) {
      const resolved = path.resolve(String(c));
      if (
        fs.existsSync(path.join(resolved, 'agent-orchestrator')) ||
        fs.existsSync(path.join(resolved, 'dashboard'))
      ) {
        return resolved;
      }
    }
    return path.resolve(process.cwd(), '..');
  })();

  assertSuperAdmin(role?: string): void {
    const normalized = (role || '').trim();
    if (normalized !== 'SUPER_ADMIN') {
      throw new ForbiddenException('Truy cập bị từ chối: Yêu cầu tuyệt đối quyền SUPER_ADMIN.');
    }
  }

  private isExcluded(name: string): boolean {
    if (IGNORED_DIRS.has(name)) return true;
    return SENSITIVE_OR_BINARY_PATTERNS.some((rx) => rx.test(name));
  }

  private getExt(relPath: string): string {
    const base = path.basename(relPath);
    if (base === '.env.example') return '.env.example';
    const ext = path.extname(base).toLowerCase();
    return ext || '(no-ext)';
  }

  private readSafeText(relPath: string): string | null {
    const ext = this.getExt(relPath);
    if (!TEXT_EXTENSIONS.has(ext) && path.basename(relPath) !== 'Dockerfile') {
      return null;
    }

    const fullPath = path.resolve(this.workspaceRoot, relPath);
    if (!fullPath.startsWith(path.resolve(this.workspaceRoot))) {
      return null;
    }

    try {
      const stat = fs.statSync(fullPath);
      if (!stat.isFile() || stat.size > MAX_READ_BYTES) {
        return null;
      }
      return fs.readFileSync(fullPath, 'utf8');
    } catch {
      return null;
    }
  }

  private walkSafe(targetDir: string, maxFiles = 200, maxDepth = 5): string[] {
    const results: string[] = [];
    const resolvedRoot = path.resolve(this.workspaceRoot);

    const visit = (currentDir: string, depth: number) => {
      if (depth > maxDepth || results.length >= maxFiles) return;
      const resolvedCurrent = path.resolve(currentDir);
      if (!resolvedCurrent.startsWith(resolvedRoot)) return;

      let entries: fs.Dirent[] = [];
      try {
        entries = fs.readdirSync(resolvedCurrent, { withFileTypes: true });
      } catch {
        return;
      }

      for (const entry of entries) {
        if (results.length >= maxFiles) break;
        if (this.isExcluded(entry.name)) continue;

        const fullPath = path.join(resolvedCurrent, entry.name);
        const relPath = path.relative(resolvedRoot, fullPath).replace(/\\/g, '/');

        if (entry.isDirectory()) {
          visit(fullPath, depth + 1);
        } else if (entry.isFile()) {
          results.push(relPath);
        }
      }
    };

    visit(targetDir, 0);
    return results;
  }

  private scanLayer(
    layerName: string,
    relTarget: string,
    collector: {
      totalLines: number;
      byExtension: Record<string, number>;
      byLayerLines: Record<string, number>;
      nestControllers: Set<string>;
      nestProviders: Set<string>;
      httpRoutes: Set<string>;
      nextRoutes: Set<string>;
      uiComponents: Set<string>;
      envKeys: Set<string>;
      staticFindings: Set<string>;
      snippets: Array<{ file: string; excerpt: string }>;
    },
  ): { report: LayerScanReport; files: string[] } {
    const targetPath = path.resolve(this.workspaceRoot, relTarget);
    const exists = fs.existsSync(targetPath);
    if (!exists) {
      return {
        report: {
          layer: layerName,
          path: relTarget,
          exists: false,
          fileCount: 0,
          lineCount: 0,
          extensions: {},
          sampleFiles: [],
          keyFindings: [`Thư mục tầng "${relTarget}" không tồn tại trên hệ thống.`],
        },
        files: [],
      };
    }

    const stat = fs.statSync(targetPath);
    const files = stat.isDirectory() ? this.walkSafe(targetPath) : [relTarget];
    const extensions: Record<string, number> = {};
    let layerLines = 0;

    for (const relFile of files) {
      const ext = this.getExt(relFile);
      extensions[ext] = (extensions[ext] || 0) + 1;
      collector.byExtension[ext] = (collector.byExtension[ext] || 0) + 1;

      const content = this.readSafeText(relFile);
      if (content === null) continue;

      const lines = content.split(/\r?\n/);
      layerLines += lines.length;
      collector.totalLines += lines.length;

      for (const m of content.matchAll(/process\.env\.([A-Z0-9_]+)/g)) {
        collector.envKeys.add(m[1]);
      }

      if (/\.ts$/.test(relFile)) {
        const ctrlMatch = content.match(/export\s+class\s+(\w+Controller)\b/);
        if (ctrlMatch) collector.nestControllers.add(`${ctrlMatch[1]} (${relFile})`);

        const svcMatch = content.match(/export\s+class\s+(\w+(?:Service|Provider|Guard|Gateway))\b/);
        if (svcMatch) collector.nestProviders.add(`${svcMatch[1]} (${relFile})`);

        for (const rm of content.matchAll(/@(Get|Post|Put|Patch|Delete)\(\s*['"`]([^'"`]*)['"`]\s*\)/g)) {
          collector.httpRoutes.add(`${rm[1].toUpperCase()} ${rm[2] || '/'} (${relFile})`);
        }
      }

      if (relFile.startsWith('dashboard/src/app/') && /\/route\.tsx?$/.test(relFile)) {
        collector.nextRoutes.add(relFile);
      }

      if (/\.tsx$/.test(relFile)) {
        const compMatch = content.match(/export\s+(?:async\s+)?function\s+([A-Z]\w*)\b/);
        if (compMatch) collector.uiComponents.add(`${compMatch[1]} (${relFile})`);
      }

      if (
        collector.snippets.length < 10 &&
        (/\.(ts|tsx|yml|yaml|conf)$/.test(relFile) || path.basename(relFile) === 'Dockerfile')
      ) {
        collector.snippets.push({
          file: relFile,
          excerpt: lines.slice(0, MAX_SNIPPET_LINES).join('\n'),
        });
      }
    }

    collector.byLayerLines[layerName] = layerLines;

    const keyFindings: string[] = [];
    if (files.length > 0) {
      keyFindings.push(`Đã lập chỉ mục ${files.length} tệp tin an toàn (${layerLines} dòng mã).`);
    }

    return {
      report: {
        layer: layerName,
        path: relTarget,
        exists: true,
        fileCount: files.length,
        lineCount: layerLines,
        extensions,
        sampleFiles: files.slice(0, 25),
        keyFindings,
      },
      files,
    };
  }

  private buildScanPayload() {
    const collector = {
      totalLines: 0,
      byExtension: {} as Record<string, number>,
      byLayerLines: {} as Record<string, number>,
      nestControllers: new Set<string>(),
      nestProviders: new Set<string>(),
      httpRoutes: new Set<string>(),
      nextRoutes: new Set<string>(),
      uiComponents: new Set<string>(),
      envKeys: new Set<string>(),
      staticFindings: new Set<string>(),
      snippets: [] as Array<{ file: string; excerpt: string }>,
    };

    const targets: Array<[string, string]> = [
      ['layer-1-gateway', 'layer-1-gateway'],
      ['layer-2-orchestrator', 'layer-2-orchestrator'],
      ['layer-3-queue', 'layer-3-queue'],
      ['layer-4-data', 'layer-4-data'],
      ['layer-5-sandbox', 'layer-5-sandbox'],
      ['litellm', 'litellm'],
      ['nginx', 'nginx'],
      ['agent-orchestrator', 'agent-orchestrator/src'],
      ['dashboard', 'dashboard/src'],
    ];

    const scannedPairs = targets.map(([layer, rel]) => this.scanLayer(layer, rel, collector));
    const layers = scannedPairs.map((p) => p.report);
    const totalFilesScanned = layers.reduce((acc, item) => acc + item.fileCount, 0);

    const byName = Object.fromEntries(layers.map((l) => [l.layer, l]));
    const analysisNotes: string[] = [
      `Các tầng đang hoạt động: ${layers.filter((l) => l.exists).length}/${layers.length}.`,
      `Tổng số tệp an toàn đã quét: ${totalFilesScanned} trên ${collector.totalLines} dòng mã.`,
    ];
    const recommendations: string[] = [
      'Dọn dẹp các tệp static findings không cần thiết và tối ưu hóa bộ nhớ đệm Redis.',
    ];

    const stats: ProjectCodeStats = {
      totalLines: collector.totalLines,
      byExtension: collector.byExtension,
      byLayerLines: collector.byLayerLines,
      symbols: {
        nestControllers: Array.from(collector.nestControllers).slice(0, 30),
        nestProviders: Array.from(collector.nestProviders).slice(0, 30),
        httpRoutes: Array.from(collector.httpRoutes).slice(0, 40),
        nextRoutes: Array.from(collector.nextRoutes).slice(0, 30),
        uiComponents: Array.from(collector.uiComponents).slice(0, 30),
      },
      envKeys: Array.from(collector.envKeys).sort().slice(0, 60),
      staticFindings: [],
    };

    return {
      totalFilesScanned,
      layers,
      stats,
      snippets: collector.snippets,
      contextSummary: {
        hasGateway: Boolean(byName['layer-1-gateway']?.exists),
        hasOrchestratorLayer: Boolean(byName['layer-2-orchestrator']?.exists),
        hasQueueLayer: Boolean(byName['layer-3-queue']?.exists),
        hasDataLayer: Boolean(byName['layer-4-data']?.exists),
        hasSandboxLayer: Boolean(byName['layer-5-sandbox']?.exists),
        hasBackendNest: Boolean(byName['agent-orchestrator']?.exists),
        hasFrontendNext: Boolean(byName['dashboard']?.exists),
        hasLiteLlm: Boolean(byName['litellm']?.exists),
        hasNginx: Boolean(byName['nginx']?.exists),
        analysisNotes,
        recommendations,
      },
    };
  }

  async scanAllLayers(actorEmail: string, actorRole: string): Promise<FullProjectScanResult> {
    this.assertSuperAdmin(actorRole);

    // Tích hợp Redis Caching cho kết quả quét (TTL 60s)
    const cacheKey = 'super_admin:project_scan_result_v1';
    try {
      const redisUrl = process.env.REDIS_URL || process.env.REDIS_CACHE_URL;
      if (redisUrl && globalThis && (globalThis as any)._scanRedisCache?.get) {
        const cached = await (globalThis as any)._scanRedisCache.get(cacheKey);
        if (cached) {
          const parsed = JSON.parse(cached);
          return { ...parsed, cached: true };
        }
      }
    } catch {
      // bỏ qua lỗi cache nếu không kết nối được Redis
    }

    const built = this.buildScanPayload();
    const result: FullProjectScanResult = {
      scannedAt: new Date().toISOString(),
      requestedBy: actorEmail || 'unknown-super-admin',
      role: 'SUPER_ADMIN',
      workspaceRoot: this.workspaceRoot,
      totalFilesScanned: built.totalFilesScanned,
      stats: built.stats,
      layers: built.layers,
      contextSummary: built.contextSummary,
      cached: false,
    };

    try {
      const redisUrl = process.env.REDIS_URL || process.env.REDIS_CACHE_URL;
      if (redisUrl && globalThis && (globalThis as any)._scanRedisCache?.set) {
        await (globalThis as any)._scanRedisCache.set(cacheKey, JSON.stringify(result), 'EX', 60);
      }
    } catch {
      // bỏ qua lỗi cache write
    }

    return result;
  }

  async runAiDeepReview(
    actorEmail: string,
    actorRole: string,
    requestedTaskId?: string,
  ): Promise<ProjectAiReviewResult> {
    this.assertSuperAdmin(actorRole);
    const taskId = (requestedTaskId || '').trim() || randomUUID().slice(0, 8);
    this.setAiTaskProgress(taskId, "ai-review", "running", 10, "Kiểm tra cấu hình LiteLLM & quyền SUPER_ADMIN");

    const baseUrl = (process.env.LITELLM_BASE_URL || '').trim().replace(/\/+$/, '');
    const apiKey = (process.env.LITELLM_MASTER_KEY || '').trim();
    const model = (process.env.PROJECT_SCAN_AI_MODEL || 'smart-llm').trim();

    if (!baseUrl) {
      this.setAiTaskProgress(taskId, "ai-review", "failed", 10, "Chưa cấu hình LITELLM_BASE_URL", "Missing LITELLM_BASE_URL");
      throw new BadGatewayException('Chưa cấu hình LITELLM_BASE_URL cho tính năng review AI sâu.');
    }

    this.setAiTaskProgress(taskId, "ai-review", "running", 25, "Quét các tầng dự án & đóng gói ngữ cảnh");
    const built = this.buildScanPayload();
    const compactContext = {
      workspaceRoot: this.workspaceRoot,
      totalFilesScanned: built.totalFilesScanned,
      stats: built.stats,
      contextSummary: built.contextSummary,
      layers: built.layers.map((l) => ({
        layer: l.layer,
        exists: l.exists,
        fileCount: l.fileCount,
        lineCount: l.lineCount,
        sampleFiles: l.sampleFiles.slice(0, 10),
      })),
      snippets: built.snippets.slice(0, 6),
    };

    const prompt = [
      'Bạn là kiến trúc sư phần mềm cao cấp và chuyên gia review code/bảo mật.',
      'Hãy phân tích thống kê quét đa tầng và các đoạn code trích dẫn bên dưới.',
      'Viết toàn bộ nội dung nhận xét, mô tả và hành động đề xuất bằng TIẾNG VIỆT tự nhiên, rõ ràng (giữ nguyên đường dẫn file, tên symbol, tên biến môi trường và mã mức độ HIGH | MEDIUM | LOW).',
      'Chỉ trả về đúng JSON hợp lệ theo schema sau:',
      '{"summary": string, "findings": [{"severity": "HIGH"|"MEDIUM"|"LOW", "category": string, "file": string, "detail": string, "action": string}], "architectureTakeaways": [string]}',
      '',
      JSON.stringify(compactContext),
    ].join('\n');

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    let rawText = '';
    try {
      this.setAiTaskProgress(taskId, "ai-review", "running", 45, `Đang gọi LiteLLM (${model}) phân tích Deep Review`);
      const response = await fetch(`${baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'system',
              content:
                'Trả lời bằng tiếng Việt ngắn gọn, chính xác, bám sát code và thống kê thực tế, chỉ xuất JSON hợp lệ.',
            },
            {
              role: 'user',
              content: prompt,
            },
          ],
        }),
        signal: AbortSignal.timeout(30000),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        this.setAiTaskProgress(taskId, "ai-review", "failed", 45, `LiteLLM review lỗi (${response.status})`, errBody.slice(0, 300));
        throw new BadGatewayException(
          `Kết nối LiteLLM review thất bại (${response.status}): ${errBody.slice(0, 300)}`,
        );
      }

      this.setAiTaskProgress(taskId, "ai-review", "running", 80, "Đã nhận phản hồi LLM, đang phân tích kết quả Deep Review");
      const json = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawText = json.choices?.[0]?.message?.content?.trim() || '';
    } catch (err: unknown) {
      if (err instanceof BadGatewayException) throw err;
      const msg = err instanceof Error ? err.message : 'Không thể kết nối đến endpoint LiteLLM review';
      this.setAiTaskProgress(taskId, "ai-review", "failed", 45, "Lỗi kết nối LiteLLM review", msg);
      throw new BadGatewayException(`Lỗi hệ thống AI review: ${msg}`);
    }

    const cleanedJson = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    this.setAiTaskProgress(taskId, "ai-review", "completed", 100, "Hoàn tất AI Deep Review");

    try {
      const parsed = JSON.parse(cleanedJson) as {
        summary?: string;
        findings?: AiReviewFinding[];
        architectureTakeaways?: string[];
      };

      return {
        reviewedAt: new Date().toISOString(),
        requestedBy: actorEmail || 'unknown-super-admin',
        role: 'SUPER_ADMIN',
        model,
        summary: parsed.summary || 'Đã hoàn thành đánh giá AI sâu trên toàn bộ các tầng dự án.',
        findings: Array.isArray(parsed.findings) ? parsed.findings.slice(0, 15) : [],
        architectureTakeaways: Array.isArray(parsed.architectureTakeaways)
          ? parsed.architectureTakeaways.slice(0, 10)
          : built.contextSummary.recommendations,
      };
    } catch {
      return {
        reviewedAt: new Date().toISOString(),
        requestedBy: actorEmail || 'unknown-super-admin',
        role: 'SUPER_ADMIN',
        model,
        summary: rawText.slice(0, 1500) || 'AI review trả về dữ liệu không phải định dạng JSON hợp lệ.',
        findings: [],
        architectureTakeaways: built.contextSummary.recommendations,
      };
    }
  }

  async runAiPlan(
    actorEmail: string,
    actorRole: string,
    input?: { goal?: string; focusFiles?: string[]; autoPush?: boolean; autoDeploy?: boolean },
    requestedTaskId?: string,
  ): Promise<ProjectAiPlanResult> {
    this.assertSuperAdmin(actorRole);
    const taskId = (requestedTaskId || '').trim() || randomUUID().slice(0, 8);
    this.setAiTaskProgress(taskId, "ai-plan", "running", 10, "Kiểm tra cấu hình LiteLLM & quyền SUPER_ADMIN");

    const baseUrl = (process.env.LITELLM_BASE_URL || '').trim().replace(/\/+$/, '');
    const apiKey = (process.env.LITELLM_MASTER_KEY || '').trim();
    const model = (process.env.PROJECT_SCAN_AI_MODEL || 'smart-llm').trim();

    if (!baseUrl) {
      this.setAiTaskProgress(taskId, "ai-plan", "failed", 10, "Chưa cấu hình LITELLM_BASE_URL", "Missing LITELLM_BASE_URL");
      throw new BadGatewayException('Chưa cấu hình LITELLM_BASE_URL cho tính năng lập kế hoạch AI.');
    }

    this.setAiTaskProgress(taskId, "ai-plan", "running", 25, "Quét các tầng dự án & tổng hợp mục tiêu kế hoạch");
    const built = this.buildScanPayload();
    const goal =
      (input?.goal || '').trim() ||
      'Cải thiện bảo mật xác thực SUPER_ADMIN, dọn dẹp static findings và tối ưu kiến trúc các layer dựa trên kết quả quét.';

    const compactContext = {
      goal,
      focusFiles: Array.isArray(input?.focusFiles) ? input.focusFiles.slice(0, 15) : [],
      workspaceRoot: this.workspaceRoot,
      totalFilesScanned: built.totalFilesScanned,
      stats: built.stats,
      contextSummary: built.contextSummary,
      snippets: built.snippets.slice(0, 6),
    };

    const prompt = [
      'Bạn là kiến trúc sư phần mềm cao cấp.',
      'Hãy phân tích trạng thái dự án và mục tiêu dưới đây, sau đó lập kế hoạch triển khai chi tiết bằng TIẾNG VIỆT.',
      'Đề xuất branchSlug ngắn gọn dạng kebab-case tiếng Anh (ví dụ: harden-super-admin-scan-guard).',
      'Chỉ trả về đúng JSON hợp lệ theo schema:',
      '{"branchSlug": string, "riskLevel": "LOW"|"MEDIUM"|"HIGH", "summary": string, "targetFiles": [string], "steps": [{"order": number, "title": string, "targetFiles": [string], "description": string}], "verificationChecks": [string]}',
      '',
      JSON.stringify(compactContext),
    ].join('\n');

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    let rawText = '';
    try {
      this.setAiTaskProgress(taskId, "ai-plan", "running", 45, `Đang gọi LiteLLM (${model}) lập kế hoạch triển khai`);
      const response = await fetch(`${baseUrl}/v1/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'system',
              content: 'Trả lời bằng tiếng Việt rõ ràng, thực tế, chỉ xuất JSON hợp lệ.',
            },
            {
              role: 'user',
              content: prompt,
            },
          ],
        }),
        signal: AbortSignal.timeout(30000),
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        this.setAiTaskProgress(taskId, "ai-plan", "failed", 45, `LiteLLM plan lỗi (${response.status})`, errBody.slice(0, 300));
        throw new BadGatewayException(
          `Kết nối LiteLLM plan thất bại (${response.status}): ${errBody.slice(0, 300)}`,
        );
      }

      this.setAiTaskProgress(taskId, "ai-plan", "running", 80, "Đã nhận phản hồi LLM, đang dựng các bước kế hoạch");
      const json = (await response.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
      };
      rawText = json.choices?.[0]?.message?.content?.trim() || '';
    } catch (err: unknown) {
      if (err instanceof BadGatewayException) throw err;
      const msg = err instanceof Error ? err.message : 'Không thể kết nối đến endpoint LiteLLM plan';
      this.setAiTaskProgress(taskId, "ai-plan", "failed", 45, "Lỗi kết nối LiteLLM plan", msg);
      throw new BadGatewayException(`Lỗi hệ thống AI plan: ${msg}`);
    }

    const cleanedJson = rawText
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();

    this.setAiTaskProgress(taskId, "ai-plan", "completed", 100, "Hoàn tất Tạo AI Plan");

    try {
      const parsed = JSON.parse(cleanedJson) as {
        branchSlug?: string;
        riskLevel?: 'LOW' | 'MEDIUM' | 'HIGH';
        summary?: string;
        targetFiles?: string[];
        steps?: AiPlanStep[];
        verificationChecks?: string[];
      };

      return {
        plannedAt: new Date().toISOString(),
        requestedBy: actorEmail || 'unknown-super-admin',
        role: 'SUPER_ADMIN',
        model,
        branchName: normalizeAiBranch(parsed.branchSlug),
        baseBranch: process.env.PROJECT_SCAN_BASE_BRANCH || 'main',
        goal,
        riskLevel:
          parsed.riskLevel === 'HIGH' || parsed.riskLevel === 'LOW' ? parsed.riskLevel : 'MEDIUM',
        summary: parsed.summary || 'Đã tạo kế hoạch cập nhật từ ngữ cảnh quét dự án.',
        targetFiles: Array.isArray(parsed.targetFiles) ? parsed.targetFiles.slice(0, 20) : [],
        steps: Array.isArray(parsed.steps) ? parsed.steps.slice(0, 12) : [],
        verificationChecks: Array.isArray(parsed.verificationChecks)
          ? parsed.verificationChecks.slice(0, 10)
          : ['npm run build', 'curl smoke test'],
        executionOptions: {
          autoPush: Boolean(input?.autoPush),
          autoDeploy: Boolean(input?.autoDeploy),
        },
      };
    } catch {
      return {
        plannedAt: new Date().toISOString(),
        requestedBy: actorEmail || 'unknown-super-admin',
        role: 'SUPER_ADMIN',
        model,
        branchName: normalizeAiBranch(goal),
        baseBranch: process.env.PROJECT_SCAN_BASE_BRANCH || 'main',
        goal,
        riskLevel: 'MEDIUM',
        summary: rawText.slice(0, 1500) || 'AI trả về nội dung kế hoạch dạng văn bản.',
        targetFiles: [],
        steps: [],
        verificationChecks: ['npm run build'],
        executionOptions: {
          autoPush: Boolean(input?.autoPush),
          autoDeploy: Boolean(input?.autoDeploy),
        },
      };
    }
  }

  async startAiPlanExecution(
    actorEmail: string,
    actorRole: string,
    input?: { plan?: Record<string, unknown>; autoPush?: boolean; autoDeploy?: boolean },
  ): Promise<AiExecutionJob> {
    this.assertSuperAdmin(actorRole);

    const plan = input?.plan;
    if (!plan || typeof plan !== 'object' || typeof plan.branchName !== 'string') {
      throw new BadGatewayException('Thiếu dữ liệu plan hợp lệ (cần branchName và targetFiles).');
    }

    const runnerUrl = (process.env.AI_PLAN_RUNNER_URL || '').trim().replace(/\/+$/, '');
    if (runnerUrl) {
      const res = await fetch(`${runnerUrl}/jobs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          plan,
          autoPush: Boolean(input?.autoPush),
          autoDeploy: Boolean(input?.autoDeploy),
          requestedBy: actorEmail || 'unknown-super-admin',
        }),
      });
      const data = (await res.json().catch(() => ({}))) as AiExecutionJob & { error?: string };
      if (!res.ok) {
        throw new BadGatewayException(data?.error || `Host runner lỗi (${res.status})`);
      }
      executionJobs.set(data.jobId, data);
      return data;
    }

    const jobId = randomUUID().slice(0, 8);
    const tmpDir = '/tmp/ai-plan-jobs';
    fs.mkdirSync(tmpDir, { recursive: true });
    const planFile = path.join(tmpDir, `plan-${jobId}.json`);
    fs.writeFileSync(planFile, JSON.stringify(plan, null, 2), 'utf8');

    const runnerPath = path.join(this.workspaceRoot, 'scripts', 'ai-plan-runner.mjs');
    const job: AiExecutionJob = {
      jobId,
      status: 'running',
      branchName: String(plan.branchName),
      requestedBy: actorEmail || 'unknown-super-admin',
      startedAt: new Date().toISOString(),
      logTail: [`Started runner for branch ${String(plan.branchName)} (job ${jobId})`],
    };
    executionJobs.set(jobId, job);

    const child = spawn(process.execPath, [runnerPath, planFile], {
      cwd: this.workspaceRoot,
      env: {
        ...process.env,
        PROJECT_SCAN_ROOT: this.workspaceRoot,
        AI_RUNNER_AUTO_PUSH: input?.autoPush ? '1' : '0',
        AI_RUNNER_AUTO_DEPLOY: input?.autoDeploy ? '1' : '0',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const appendLines = (chunk: Buffer) => {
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

    return job;
  }

  async getAiPlanExecutionStatus(actorRole: string, jobId: string): Promise<AiExecutionJob> {
    this.assertSuperAdmin(actorRole);
    const cleanId = (jobId || '').trim();
    const runnerUrl = (process.env.AI_PLAN_RUNNER_URL || '').trim().replace(/\/+$/, '');
    if (runnerUrl && cleanId) {
      const res = await fetch(`${runnerUrl}/jobs/${encodeURIComponent(cleanId)}`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (res.ok) {
        const remoteJob = (await res.json()) as AiExecutionJob;
        executionJobs.set(cleanId, remoteJob);
        return remoteJob;
      }
    }
    const job = executionJobs.get(cleanId);
    if (!job) {
      throw new BadGatewayException(`Không tìm thấy job thực thi: ${jobId}`);
    }
    return job;
  }
  getAiTaskProgress(actorRole: string, taskId: string): AiTaskProgressState {
    this.assertSuperAdmin(actorRole);
    const found = aiTaskProgressMap.get((taskId || "").trim());
    if (!found) {
      return {
        taskId,
        kind: "ai-review",
        status: "failed",
        progress: 0,
        currentStep: "Không tìm thấy tiến trình tác vụ trên NestJS",
        updatedAt: new Date().toISOString(),
        error: "Task not found",
      };
    }
    return found;
  }

  private setAiTaskProgress(
    taskId: string,
    kind: "ai-review" | "ai-plan",
    status: "running" | "completed" | "failed",
    progress: number,
    currentStep: string,
    error?: string,
  ): AiTaskProgressState {
    const state: AiTaskProgressState = {
      taskId,
      kind,
      status,
      progress: Math.max(0, Math.min(100, Math.round(progress))),
      currentStep,
      updatedAt: new Date().toISOString(),
      ...(error ? { error } : {}),
    };
    aiTaskProgressMap.set(taskId, state);
    return state;
  }
}
