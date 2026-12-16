import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import type { IncomingMessage, ServerResponse } from "node:http";
import { SocialPostsService } from "./social-posts.service";

function readRequestBuffer(req: IncomingMessage & { body?: unknown }): Promise<Buffer> {
  if (Buffer.isBuffer(req.body)) {
    return Promise.resolve(req.body);
  }
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer | string) => {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    });
    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

@Controller("social-posts")
export class SocialPostsController {
  constructor(private readonly socialPostsService: SocialPostsService) {}

  @Get()
  list(@Query("q") q?: string, @Query("tag") tag?: string) {
    return this.socialPostsService.listPosts({ q, tag });
  }

  @Get(":id")
  getOne(@Param("id") id: string) {
    return this.socialPostsService.getPost(id);
  }

  @Get(":id/files/:filename")
  async getFile(
    @Param("id") id: string,
    @Param("filename") filename: string,
    @Headers("range") range: string | undefined,
    @Res() res: ServerResponse,
  ) {
    const media = await this.socialPostsService.openFileStream(id, filename, range);
    res.writeHead(media.status, {
      "Content-Type": media.contentType,
      ...(media.contentLength ? { "Content-Length": media.contentLength } : {}),
      ...(media.contentRange ? { "Content-Range": media.contentRange } : {}),
      ...(media.acceptRanges ? { "Accept-Ranges": media.acceptRanges } : {}),
    });
    media.stream.pipe(res);
  }

  @Post()
  async create(
    @Req() req: IncomingMessage & { body?: unknown },
    @Headers("content-type") contentType: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    if (contentType && contentType.includes("multipart/form-data")) {
      const buf = await readRequestBuffer(req);
      return this.socialPostsService.createPostMultipart(buf, contentType);
    }
    return this.socialPostsService.createPost(body || {});
  }

  @Put(":id")
  async replace(
    @Param("id") id: string,
    @Req() req: IncomingMessage & { body?: unknown },
    @Headers("content-type") contentType: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    if (contentType && contentType.includes("multipart/form-data")) {
      const buf = await readRequestBuffer(req);
      return this.socialPostsService.updatePostMultipart("PUT", id, buf, contentType);
    }
    return this.socialPostsService.replacePost(id, body || {});
  }

  @Patch(":id")
  async update(
    @Param("id") id: string,
    @Req() req: IncomingMessage & { body?: unknown },
    @Headers("content-type") contentType: string | undefined,
    @Body() body: Record<string, unknown>,
  ) {
    if (contentType && contentType.includes("multipart/form-data")) {
      const buf = await readRequestBuffer(req);
      return this.socialPostsService.updatePostMultipart("PATCH", id, buf, contentType);
    }
    return this.socialPostsService.updatePost(id, body || {});
  }

  @Delete(":id/files/:filename")
  removeFile(@Param("id") id: string, @Param("filename") filename: string) {
    return this.socialPostsService.deleteFile(id, filename);
  }

  @Delete(":id")
  remove(@Param("id") id: string) {
    return this.socialPostsService.deletePost(id);
  }
}
