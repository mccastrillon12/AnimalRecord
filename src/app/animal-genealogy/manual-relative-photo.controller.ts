import {
  Controller,
  Get,
  Header,
  Headers,
  Param,
  ParseUUIDPipe,
  Put,
  Request,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { ManualRelativePhotos } from '../../context/animal-genealogy/application/manual-relative-photos';
import { MANUAL_PHOTO_MAX_BYTES } from '../../context/animal-genealogy/domain/manual-relative-photo';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../shared/authenticated-request';

class ManualPhotoResponse {
  @ApiProperty({ format: 'uuid' }) photoRevision: string;
}

class ManualPhotoUrlResponse extends ManualPhotoResponse {
  @ApiProperty({ format: 'uri' }) downloadUrl: string;
  @ApiProperty() expiresIn: number;
}

@ApiTags('animal-genealogy')
@Controller('animals/:animalId/genealogy/manual-relatives/:relativeId/photo')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
export class ManualRelativePhotoController {
  constructor(private readonly photos: ManualRelativePhotos) {}

  @Put()
  @Header('Cache-Control', 'private, no-store')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { files: 1, fields: 0, fileSize: MANUAL_PHOTO_MAX_BYTES + 1 },
    }),
  )
  @ApiOperation({ summary: 'Upload or replace a photo of a manual relative' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiHeader({
    name: 'If-Match',
    required: true,
    description: 'Quoted photo revision or "0" for the first photo',
  })
  @ApiOkResponse({ type: ManualPhotoResponse })
  replace(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('relativeId', ParseUUIDPipe) relativeId: string,
    @Headers('Idempotency-Key') operation: string,
    @Headers('If-Match') ifMatch: string,
    @UploadedFile() file?: { buffer: Buffer },
  ): Promise<ManualPhotoResponse> {
    return this.photos.replace(
      req.user.id,
      animalId,
      relativeId,
      operation,
      ifMatch,
      file?.buffer,
    );
  }

  @Get('download-url')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Get a temporary URL for the current manual relative photo',
  })
  @ApiOkResponse({ type: ManualPhotoUrlResponse })
  download(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('relativeId', ParseUUIDPipe) relativeId: string,
  ): Promise<ManualPhotoUrlResponse> {
    return this.photos.download(req.user.id, animalId, relativeId);
  }
}
