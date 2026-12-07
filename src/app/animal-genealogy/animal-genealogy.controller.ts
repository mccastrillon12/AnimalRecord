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
  Patch,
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
import { ManualRelativeDetails } from '../../context/animal-genealogy/application/manual-relative-details';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../shared/authenticated-request';
import {
  AnimalGenealogyPageDto,
  AnimalGenealogyResponseDto,
  CreateManualRelativeDto,
  EditManualRelativeDto,
  ManualRelativeDetailDto,
  ManualRelativeDetailQuery,
  ManualRelativeResponseDto,
} from './animal-genealogy.dto';

@ApiTags('animal-genealogy')
@Controller('animals/:animalId/genealogy')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
export class AnimalGenealogyController {
  constructor(
    private readonly genealogy: AnimalGenealogy,
    private readonly details: ManualRelativeDetails,
  ) {}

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

  @Get('manual-relatives/:relativeId')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'Read a manual relative in an owned or confirmed shared family branch',
  })
  @ApiResponse({ status: 200, type: ManualRelativeDetailDto })
  detail(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('relativeId', ParseUUIDPipe) relativeId: string,
    @Query() query: ManualRelativeDetailQuery,
  ) {
    return this.details.read(
      req.user.id,
      animalId,
      relativeId,
      query.familyBranchId,
    );
  }

  @Patch('manual-relatives/:relativeId')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Update the profile of a manual relative as its creator',
  })
  @ApiResponse({ status: 200, type: ManualRelativeResponseDto })
  @ApiResponse({
    status: 403,
    description:
      'The requester must own the tree and have created the relative',
  })
  @ApiResponse({
    status: 409,
    description:
      'The relative changed during editing or the animal is reserved',
  })
  edit(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('relativeId', ParseUUIDPipe) relativeId: string,
    @Body() body: EditManualRelativeDto,
  ) {
    return this.genealogy.editManual(req.user.id, animalId, relativeId, body);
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
