import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { ManualGenealogyHistoryReader } from '../../context/animal-genealogy/application/manual-genealogy-history';
import { RegisteredGenealogy } from '../../context/animal-genealogy/application/registered-genealogy';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../shared/authenticated-request';
import {
  AnimalGenealogyPageDto,
  AnimalGenealogyResponseDto,
} from './animal-genealogy.dto';

class ManualGenealogyHistoryResponse extends AnimalGenealogyResponseDto {
  @ApiProperty({ format: 'uuid' }) periodId: string;
  @ApiProperty({ format: 'date-time' }) capturedAt: string;
  @ApiProperty({ example: true }) readOnly: boolean;
}

@ApiTags('animal-genealogy')
@Controller('animal-ownership-history/:periodId/genealogy')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
export class ManualGenealogyHistoryController {
  constructor(
    private readonly history: ManualGenealogyHistoryReader,
    private readonly registered: RegisteredGenealogy,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'Read the genealogy captured at the end of a past ownership period',
  })
  @ApiOkResponse({ type: ManualGenealogyHistoryResponse })
  list(
    @Request() req: AuthenticatedRequest,
    @Param('periodId', ParseUUIDPipe) periodId: string,
    @Query() query: AnimalGenealogyPageDto,
  ): Promise<ManualGenealogyHistoryResponse> {
    return this.history.list(req.user.id, periodId, query.limit, query.cursor);
  }

  @Get('registered-links')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'Read registered genealogy links captured in a past ownership period',
  })
  listRegistered(
    @Request() req: AuthenticatedRequest,
    @Param('periodId', ParseUUIDPipe) periodId: string,
    @Query() query: AnimalGenealogyPageDto,
  ) {
    return this.registered.listHistorical(
      req.user.id,
      periodId,
      query.limit,
      query.cursor,
    );
  }

  @Get('manual-relatives/:relativeId/photo/download-url')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'Get a temporary URL for the photo captured in a past ownership period',
  })
  download(
    @Request() req: AuthenticatedRequest,
    @Param('periodId', ParseUUIDPipe) periodId: string,
    @Param('relativeId', ParseUUIDPipe) relativeId: string,
  ) {
    return this.history.download(req.user.id, periodId, relativeId);
  }
}
