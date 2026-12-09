import {
  BadRequestException,
  Controller,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { MenuImportService } from './menu-import.service';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

type UploadedImage = { buffer: Buffer; mimetype: string };

@Controller('menu/import')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'MANAGER')
export class MenuImportController {
  constructor(private readonly importer: MenuImportService) {}

  @Post()
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_BYTES, files: 1 },
      fileFilter: (_req, file, cb) => {
        if (ALLOWED_TYPES.includes(file.mimetype)) {
          cb(null, true);
        } else {
          cb(new BadRequestException('Upload a JPG, PNG or WEBP photo'), false);
        }
      },
    }),
  )
  async importMenu(@UploadedFile() file?: UploadedImage) {
    if (!file) {
      throw new BadRequestException('Choose a photo of the menu');
    }
    return this.importer.extractPreview(file.buffer, file.mimetype);
  }
}
