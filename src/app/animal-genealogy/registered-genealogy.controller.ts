import {
  Body,
  Controller,
  Get,
  Header,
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
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { IsIn, IsString, IsUUID, MaxLength } from 'class-validator';
import type { Response } from 'express';
import { RegisteredGenealogy } from '../../context/animal-genealogy/application/registered-genealogy';
import {
  MANUAL_RELATIONSHIPS,
  type ManualRelationship,
} from '../../context/animal-genealogy/domain/manual-relative';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../shared/authenticated-request';
import { AnimalGenealogyPageDto } from './animal-genealogy.dto';

class AnimalCodeQuery {
  @ApiProperty({ example: 'AR-F012' })
  @IsString()
  @MaxLength(40)
  code: string;
}

class RegisteredLinkBody {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  relativeAnimalId: string;

  @ApiProperty({ enum: MANUAL_RELATIONSHIPS })
  @IsIn(MANUAL_RELATIONSHIPS)
  relationship: ManualRelationship;
}

@ApiTags('animal-genealogy')
@Controller('animals/:animalId/genealogy')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
export class RegisteredGenealogyController {
  constructor(private readonly genealogy: RegisteredGenealogy) {}

  @Get('registered-animals')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Look up a relative by their complete AnimalRecord code',
  })
  lookup(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Query() query: AnimalCodeQuery,
  ) {
    return this.genealogy.lookup(req.user.id, animalId, query.code);
  }

  @Get('registered-links')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'List confirmed registered relatives of an animal' })
  list(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Query() query: AnimalGenealogyPageDto,
  ) {
    return this.genealogy.list(
      req.user.id,
      animalId,
      query.limit,
      query.cursor,
    );
  }

  @Post('registered-links')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Confirm a genealogy link between animals of the same owner',
  })
  async add(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Body() body: RegisteredLinkBody,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.genealogy.add(
      req.user.id,
      animalId,
      body.relativeAnimalId,
      body.relationship,
    );
    response.status(result.created ? 201 : 200);
    return result.link;
  }
}
