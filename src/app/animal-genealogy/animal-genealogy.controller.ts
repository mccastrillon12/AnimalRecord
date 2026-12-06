import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Request,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import { AnimalGenealogy } from '../../context/animal-genealogy/application/animal-genealogy';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../shared/authenticated-request';
import {
  AnimalGenealogyPageDto,
  AnimalGenealogyResponseDto,
  CreateManualRelativeDto,
  ManualRelativeResponseDto,
} from './animal-genealogy.dto';

@ApiTags('animal-genealogy')
@Controller('animals/:animalId/genealogy')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
export class AnimalGenealogyController {
  constructor(private readonly genealogy: AnimalGenealogy) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'List relatives in an owned animal genealogy' })
  @ApiResponse({ status: 200, type: AnimalGenealogyResponseDto })
  list(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Query() query: AnimalGenealogyPageDto,
  ): Promise<AnimalGenealogyResponseDto> {
    return this.genealogy.list(
      req.user.id,
      animalId,
      query.limit,
      query.cursor,
    );
  }

  @Post('manual-relatives')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Add a manual relative to an owned animal genealogy',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiResponse({ status: 201, type: ManualRelativeResponseDto })
  @ApiResponse({
    status: 200,
    type: ManualRelativeResponseDto,
    description: 'Replay of an existing manual relative',
  })
  async addManual(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Headers('Idempotency-Key') key: string,
    @Body() body: CreateManualRelativeDto,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ManualRelativeResponseDto> {
    const result = await this.genealogy.addManual(
      req.user.id,
      animalId,
      key,
      body,
    );
    response.status(result.created ? 201 : 200);
    return result.relative;
  }

  @Delete('manual-relatives/:relativeId')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Remove a manual relative while preserving other family members',
  })
  @ApiResponse({
    status: 204,
    description: 'The manual relative is absent from the active tree',
  })
  @ApiResponse({
    status: 409,
    description:
      'The tree is reserved, the branch is pending or another relative depends on the selected node',
  })
  removeManual(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('relativeId', ParseUUIDPipe) relativeId: string,
  ) {
    return this.genealogy.removeManual(req.user.id, animalId, relativeId);
  }
}
