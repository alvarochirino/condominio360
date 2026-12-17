import {
  BadRequestException,
  Controller,
  Get,
  Headers,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { randomUUID } from 'crypto';
import { createReadStream, existsSync, mkdirSync, writeFileSync } from 'fs';
import { extname, join, resolve } from 'path';
import type { Response } from 'express';
import { Readable } from 'stream';
import type { RequestContext } from '../../common/context';
import { Ctx, Public } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { verifySignature } from './file-sign';

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const MAX_BYTES = 8 * 1024 * 1024;
/** Videos propios del canal de los velatacuses (fase 13): sólo administración, MP4 de hasta 50 MB. */
const VIDEO = 'video/mp4';
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

/** Interpreta `Range: bytes=a-b` (un solo rango). */
export function parseRange(h: string | undefined, size: number): { start: number; end: number } | null | 'invalid' {
  if (!h) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(h.trim());
  if (!m || (!m[1] && !m[2])) return 'invalid';
  let start: number;
  let end: number;
  if (!m[1]) {
    start = Math.max(0, size - Number(m[2]));
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  }
  if (start > end || start >= size) return 'invalid';
  return { start, end };
}

/** Almacenamiento de archivos: disco local (desarrollo) o S3/MinIO (producción). */
@Injectable()
export class StorageService {
  private s3?: S3Client;
  constructor(private readonly cfg: ConfigService) {
    if (this.driver === 's3') {
      this.s3 = new S3Client({
        region: cfg.get('storage.s3.region'),
        endpoint: cfg.get('storage.s3.endpoint'),
        forcePathStyle: true,
        credentials: {
          accessKeyId: cfg.get<string>('storage.s3.accessKey') ?? '',
          secretAccessKey: cfg.get<string>('storage.s3.secretKey') ?? '',
        },
      });
    }
  }

  get driver() {
    return this.cfg.get<'local' | 's3'>('storage.driver') ?? 'local';
  }

  private get localDir() {
    return resolve(this.cfg.get<string>('storage.localDir') ?? './uploads');
  }

  async put(key: string, body: Buffer, mimeType: string) {
    if (this.s3) {
      await this.s3.send(
        new PutObjectCommand({ Bucket: this.cfg.get('storage.s3.bucket'), Key: key, Body: body, ContentType: mimeType }),
      );
      return;
    }
    const path = join(this.localDir, key);
    mkdirSync(join(path, '..'), { recursive: true });
    writeFileSync(path, body);
  }

  async get(key: string, range?: { start: number; end: number }): Promise<Readable> {
    if (this.s3) {
      const r = await this.s3.send(
        new GetObjectCommand({ Bucket: this.cfg.get('storage.s3.bucket'), Key: key, ...(range ? { Range: `bytes=${range.start}-${range.end}` } : {}) }),
      );
      return r.Body as Readable;
    }
    const path = join(this.localDir, key);
    if (!existsSync(path)) throw new NotFoundException();
    return createReadStream(path, range);
  }
}

@ApiTags('files')
@Controller('files')
export class FilesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
    private readonly cfg: ConfigService,
  ) {}

  @ApiBearerAuth()
  @ApiConsumes('multipart/form-data')
  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_VIDEO_BYTES } }))
  async upload(@Ctx() ctx: RequestContext, @UploadedFile() file?: Express.Multer.File) {
    if (!file) throw new BadRequestException('Adjuntá un archivo en el campo "file"');
    if (file.mimetype === VIDEO) {
      if (!ctx.hasRole('ADMINISTRADOR', 'ORG_ADMIN')) throw new BadRequestException('Formato no permitido (JPG, PNG, WEBP o PDF)');
    } else {
      if (!ALLOWED.includes(file.mimetype)) throw new BadRequestException('Formato no permitido (JPG, PNG, WEBP o PDF)');
      if (file.size > MAX_BYTES) throw new BadRequestException('El archivo supera los 8 MB');
    }
    const key = `${ctx.condominiumId}/${new Date().toISOString().slice(0, 7)}/${randomUUID()}${extname(file.originalname).toLowerCase()}`;
    await this.storage.put(key, file.buffer, file.mimetype);
    const f = await this.prisma.fileObject.create({
      data: {
        condominiumId: ctx.condominiumId,
        key,
        originalName: file.originalname,
        mimeType: file.mimetype,
        sizeBytes: file.size,
        uploadedById: ctx.userId,
      },
    });
    return { id: f.id, url: `${this.cfg.get('publicUrl')}/api/v1/files/${f.id}` };
  }

  /**
   * Descarga por id (cuid no adivinable). Los archivos privados (fotos de paquetes) piden además una
   * URL firmada vigente (`exp` + `sig`), que sólo entrega la API a quien puede verlos.
   */
  @Public()
  @Get(':id')
  async download(
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
    @Query('exp') exp?: string,
    @Query('sig') sig?: string,
    @Headers('range') rangeHeader?: string,
  ) {
    const f = await this.prisma.fileObject.findUnique({ where: { id } });
    if (!f) throw new NotFoundException();
    if (f.private && !verifySignature(this.cfg.get<string>('jwt.accessSecret') ?? '', id, exp, sig)) throw new NotFoundException();
    res.set({ 'Content-Type': f.mimeType, 'Cache-Control': 'private, max-age=86400', 'Accept-Ranges': 'bytes' });
    // Los reproductores de video (AVPlayer/ExoPlayer) piden el archivo por partes.
    const range = parseRange(rangeHeader, f.sizeBytes);
    if (range === 'invalid') {
      res.status(416).set('Content-Range', `bytes */${f.sizeBytes}`);
      return;
    }
    if (range) {
      res.status(206).set({ 'Content-Range': `bytes ${range.start}-${range.end}/${f.sizeBytes}`, 'Content-Length': String(range.end - range.start + 1) });
      return new StreamableFile(await this.storage.get(f.key, range));
    }
    return new StreamableFile(await this.storage.get(f.key), { length: f.sizeBytes });
  }
}

@Module({ controllers: [FilesController], providers: [StorageService], exports: [StorageService] })
export class FilesModule {}
