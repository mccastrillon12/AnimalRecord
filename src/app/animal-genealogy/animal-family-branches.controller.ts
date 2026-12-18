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
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiNoContentResponse,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
  OmitType,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsObject,
  IsUUID,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import type { Response } from 'express';
import { AnimalFamilyBranches } from '../../context/animal-genealogy/application/animal-family-branches';
import { GenealogyRequests } from '../../context/animal-genealogy/application/genealogy-requests';
import {
  familyBranchView,
  type FamilyMember,
  type FamilyMemberInput,
} from '../../context/animal-genealogy/domain/family-branch';
import { InvalidArgumentError } from '../../context/shared/domain/errors/InvalidArgumentError';
import {
  FAMILY_REMOVALS,
  type FamilyRemoval,
} from '../../context/animal-genealogy/domain/family-removal';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../shared/authenticated-request';
import {
  AnimalGenealogyPageDto,
  CreateManualRelativeDto,
  ManualBirthEstimateDto,
} from './animal-genealogy.dto';

const memberTypes = ['MANUAL', 'REGISTERED'] as const;
class FamilyRemovalQuery {
  @ApiProperty({ enum: FAMILY_REMOVALS })
  @IsIn(FAMILY_REMOVALS)
  relationship: FamilyRemoval;
}
class FamilyMemberDetailsDto extends OmitType(CreateManualRelativeDto, [
  'anchorId',
  'familyPartnerId',
  'relationship',
] as const) {}

class FamilyMemberInputDto {
  @ApiProperty({ enum: memberTypes })
  @IsIn(memberTypes)
  type: FamilyMember['type'];

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Required for REGISTERED',
  })
  @ValidateIf(
    (node: FamilyMemberInputDto, value: unknown) =>
      node.type === 'REGISTERED' || value !== undefined,
  )
  @IsUUID()
  animalId?: string;

  @ApiPropertyOptional({
    type: FamilyMemberDetailsDto,
    description: 'Required for MANUAL',
  })
  @ValidateIf(
    (node: FamilyMemberInputDto, value: unknown) =>
      node.type === 'MANUAL' || value !== undefined,
  )
  @IsObject()
  @ValidateNested()
  @Type(() => FamilyMemberDetailsDto)
  details?: FamilyMemberDetailsDto;
}

class CompleteFamilyPartnerDto extends FamilyMemberInputDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Registered child in the branch whose second parent is created manually.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsUUID()
  childAnimalId?: string;
}

class CreateFamilyBranchDto {
  @ApiPropertyOptional({ type: FamilyMemberInputDto })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => FamilyMemberInputDto)
  child?: FamilyMemberInputDto;
}

class FamilyMemberDto extends ManualBirthEstimateDto implements FamilyMember {
  @ApiPropertyOptional() ownerName?: string;
  @ApiPropertyOptional({
    type: String,
    enum: ['MALE', 'FEMALE'],
    nullable: true,
  })
  sex?: FamilyMember['sex'];
  @ApiProperty({ enum: memberTypes }) type: FamilyMember['type'];
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() name: string;
  @ApiPropertyOptional() code?: string;
  @ApiPropertyOptional({ example: '2022-08-10' }) birthDate?: string;
  @ApiPropertyOptional() isAlive?: boolean;
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  deathDate?: string | null;
  @ApiPropertyOptional({ format: 'uuid' }) treeAnimalId?: string;
  @ApiPropertyOptional({
    type: [String],
    description:
      'Explicit remaining parent IDs for a child with a removed link',
  })
  parentIds?: string[];
}

class FamilyParentProcessChildDto {
  @ApiProperty({ format: 'uuid' }) childId: string;
  @ApiProperty({ format: 'uuid' }) requestId: string;
  @ApiProperty({
    enum: ['PENDING', 'READY', 'ACCEPTED', 'REJECTED', 'CANCELLED', 'EXPIRED'],
  })
  status: string;
}

class FamilyParentProcessDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({
    enum: ['PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED', 'EXPIRED'],
  })
  status: string;
  @ApiProperty({ type: [FamilyParentProcessChildDto] })
  children: FamilyParentProcessChildDto[];
}

class PendingFamilyPartnerDto {
  @ApiProperty({ format: 'uuid' }) requestId: string;
  @ApiProperty({ type: FamilyMemberDto }) candidate: FamilyMemberDto;
  @ApiProperty({ format: 'date-time' }) expiresAt: string;
  @ApiPropertyOptional({ example: true }) allowsChildWrites?: true;
  @ApiPropertyOptional({ type: FamilyParentProcessDto })
  process?: FamilyParentProcessDto;
}

class FamilyPartnerApprovalInputDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  candidateAnimalId: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Confirmed child used to open the branch. All eligible children are included in the proposal.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsUUID()
  childAnimalId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'ID of a confirmed manual child in the originating family branch.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsUUID()
  manualChildId?: string;

  @ApiPropertyOptional({
    description:
      'After accepting the replacement, invite the tutor to confirm each existing child separately.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  inviteChildrenSeparately?: boolean;
}

class FamilyApprovalProgressDto {
  @ApiProperty({ minimum: 0 }) required: number;
  @ApiProperty({ minimum: 0 }) accepted: number;
  @ApiProperty() canDecide: boolean;
  @ApiPropertyOptional({ enum: ['ACCEPT', 'REJECT'] })
  viewerDecision?: 'ACCEPT' | 'REJECT';
}

class RequestedFamilyPartnerDto {
  @ApiProperty({ format: 'uuid' }) familyBranchId: string;
  @ApiProperty({ type: [FamilyMemberDto] }) children: FamilyMemberDto[];
  @ApiPropertyOptional({ type: FamilyMemberDto }) candidate?: FamilyMemberDto;
  @ApiPropertyOptional({ example: true }) inviteChildrenSeparately?: true;
  @ApiPropertyOptional({ type: [String] }) childRequestIds?: string[];
  @ApiPropertyOptional({ format: 'uuid' }) initiatorAnimalId?: string;
  @ApiPropertyOptional({ format: 'uuid' }) processId?: string;
  @ApiPropertyOptional({ type: FamilyParentProcessDto })
  process?: FamilyParentProcessDto;
  @ApiPropertyOptional({ type: FamilyApprovalProgressDto })
  approvals?: FamilyApprovalProgressDto;
}

class FamilyPartnerRequestDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ example: 'PENDING' }) status: string;
  @ApiProperty({ type: RequestedFamilyPartnerDto })
  familyPartner: RequestedFamilyPartnerDto;
}

class FamilyChildApprovalDto {
  @ApiProperty({ type: FamilyMemberInputDto })
  @IsObject()
  @ValidateNested()
  @Type(() => FamilyMemberInputDto)
  child: FamilyMemberInputDto;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Selected family branch. Omit both IDs to open a branch for the first child.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsUUID()
  familyBranchId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Other animal in a confirmed PARTNER link. Use either this or familyBranchId.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsUUID()
  partnerAnimalId?: string;

  @ApiPropertyOptional({
    description:
      'Associate an existing confirmed parental link without changing its parents.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  associateConfirmed?: boolean;

  @ApiPropertyOptional({
    description:
      'Ask to add the selected partner as parent of a registered child already in the branch.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  linkExistingChild?: boolean;
}

class RequestedFamilyChildDto {
  @ApiProperty({ format: 'uuid' }) familyBranchId: string;
  @ApiProperty({ type: FamilyMemberDto }) child: FamilyMemberDto;
  @ApiPropertyOptional({ example: true }) initiatedByChild?: true;
  @ApiPropertyOptional({ format: 'uuid' }) partnerRequestId?: string;
  @ApiPropertyOptional({ type: FamilyApprovalProgressDto })
  approvals?: FamilyApprovalProgressDto;
  @ApiPropertyOptional({ type: FamilyMemberDto, nullable: true })
  partner?: FamilyMemberDto | null;
}

class FamilyChildRequestDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ example: 'PENDING' }) status: string;
  @ApiProperty({ type: RequestedFamilyChildDto })
  familyChild: RequestedFamilyChildDto;
}

export class FamilyBranchDto {
  @ApiProperty({ format: 'uuid', description: 'Persistent familyBranchId' })
  id: string;
  @ApiProperty({ type: FamilyMemberDto }) root: FamilyMemberDto;
  @ApiProperty({ type: FamilyMemberDto, nullable: true })
  partner: FamilyMemberDto | null;
  @ApiPropertyOptional({ type: PendingFamilyPartnerDto })
  pendingPartner?: PendingFamilyPartnerDto;
  @ApiPropertyOptional({ format: 'uuid' }) confirmedPartnerRequestId?: string;
  @ApiPropertyOptional({ example: true })
  partnershipEnded?: true;
  @ApiProperty({ type: [FamilyMemberDto] }) children: FamilyMemberDto[];
  @ApiProperty() revision: number;
}

class FamilyBranchPageDto {
  @ApiProperty({ type: [FamilyBranchDto] }) items: FamilyBranchDto[];
  @ApiPropertyOptional({ format: 'uuid' }) nextCursor?: string;
}

class FamilyBranchHistoryDto extends FamilyBranchPageDto {
  @ApiProperty({ format: 'uuid' }) animalId: string;
  @ApiProperty({ format: 'uuid' }) periodId: string;
  @ApiProperty({ example: true }) readOnly: boolean;
}

function member(input: FamilyMemberInputDto): FamilyMemberInput {
  if (
    input.type === 'REGISTERED' &&
    input.animalId &&
    input.details === undefined
  )
    return { type: input.type, animalId: input.animalId };
  if (input.type === 'MANUAL' && input.details && input.animalId === undefined)
    return { type: input.type, details: input.details };
  throw new InvalidArgumentError(
    'Provide the registered animal ID or the manual details',
  );
}

@ApiTags('animal-genealogy')
@Controller(
  'animals/:animalId/genealogy/family-branches/:familyBranchId/partner-requests',
)
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
export class FamilyPartnerRequestsController {
  constructor(private readonly requests: GenealogyRequests) {}

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'Ask another tutor to approve the second parent in an open family branch',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiCreatedResponse({ type: FamilyPartnerRequestDto })
  @ApiOkResponse({ type: FamilyPartnerRequestDto })
  async create(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('familyBranchId', ParseUUIDPipe) familyBranchId: string,
    @Headers('Idempotency-Key') key: string,
    @Body() body: FamilyPartnerApprovalInputDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.requests.createFamilyPartner(req.user.id, key, {
      animalId,
      familyBranchId,
      candidateAnimalId: body.candidateAnimalId,
      childAnimalId: body.childAnimalId,
      manualChildId: body.manualChildId,
      inviteChildrenSeparately: body.inviteChildrenSeparately,
    });
    response.status(result.created ? 201 : 200);
    return result.request;
  }
}

class FamilyCompletionInputDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() rootAnimalId: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() candidateAnimalId: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() childAnimalId: string;
}

@ApiTags('animal-genealogy')
@Controller('animals/:animalId/genealogy/family-completion-requests')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
export class FamilyCompletionRequestsController {
  constructor(private readonly requests: GenealogyRequests) {}

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Request family completion by the three registered animals',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiCreatedResponse({ type: FamilyPartnerRequestDto })
  @ApiOkResponse({ type: FamilyPartnerRequestDto })
  async create(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Headers('Idempotency-Key') key: string,
    @Body() body: FamilyCompletionInputDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.requests.createFamilyPartner(req.user.id, key, {
      animalId,
      ...body,
    });
    response.status(result.created ? 201 : 200);
    return result.request;
  }
}

class FirstParentInputDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() parentAnimalId: string;
}

@ApiTags('animal-genealogy')
@Controller('animals/:animalId/genealogy/first-parent-requests')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
export class FirstParentRequestsController {
  constructor(private readonly requests: GenealogyRequests) {}

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Ask a registered animal to confirm first parentage',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiCreatedResponse({ type: FamilyChildRequestDto })
  @ApiOkResponse({ type: FamilyChildRequestDto })
  async create(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Headers('Idempotency-Key') key: string,
    @Body() body: FirstParentInputDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.requests.createFirstParent(req.user.id, key, {
      animalId,
      parentAnimalId: body.parentAnimalId,
    });
    response.status(result.created ? 201 : 200);
    return result.request;
  }
}

@ApiTags('animal-genealogy')
@Controller('animals/:animalId/genealogy/family-child-requests')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
export class FamilyChildRequestsController {
  constructor(private readonly requests: GenealogyRequests) {}

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'Request consent for a child in a family branch or associate a confirmed child',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiCreatedResponse({ type: FamilyChildRequestDto })
  @ApiOkResponse({ type: FamilyChildRequestDto })
  async create(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Headers('Idempotency-Key') key: string,
    @Body() body: FamilyChildApprovalDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.requests.createFamilyChild(req.user.id, key, {
      animalId,
      familyBranchId: body.familyBranchId,
      partnerAnimalId: body.partnerAnimalId,
      child: member(body.child),
      associateConfirmed: body.associateConfirmed,
      linkExistingChild: body.linkExistingChild,
    });
    response.status(result.created ? 201 : 200);
    return result.request;
  }
}

@ApiTags('animal-genealogy')
@Controller('animals/:animalId/genealogy/family-branches')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
export class AnimalFamilyBranchesController {
  constructor(private readonly branches: AnimalFamilyBranches) {}

  @Delete(':familyBranchId/members/:memberId')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Remove a confirmed relationship in this family branch',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiNoContentResponse()
  removeMember(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('familyBranchId', ParseUUIDPipe) branchId: string,
    @Param('memberId', ParseUUIDPipe) memberId: string,
    @Query() query: FamilyRemovalQuery,
    @Headers('Idempotency-Key') key: string,
  ) {
    return this.branches.removeMember(
      req.user.id,
      animalId,
      branchId,
      memberId,
      query.relationship,
      key,
    );
  }

  @Post(':familyBranchId/manual-children/:manualId/second-parent')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'Confirm or request the missing parent of an existing manual child',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  repairManualChild(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('familyBranchId', ParseUUIDPipe) branchId: string,
    @Param('manualId', ParseUUIDPipe) childId: string,
    @Headers('Idempotency-Key') key: string,
  ) {
    return this.branches.repairManualChild(
      req.user.id,
      animalId,
      branchId,
      childId,
      key,
    );
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: FamilyBranchPageDto })
  @ApiOperation({ summary: 'List family branches of an owned animal' })
  list(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Query() page: AnimalGenealogyPageDto,
  ) {
    return this.branches.list(req.user.id, animalId, page.limit, page.cursor);
  }

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'Create a family branch with an empty partner slot and an optional first child',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiOkResponse({ type: FamilyBranchDto })
  @ApiCreatedResponse({ type: FamilyBranchDto })
  async create(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Headers('Idempotency-Key') key: string,
    @Body() body: CreateFamilyBranchDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.branches.create(
      req.user.id,
      animalId,
      key,
      body.child && member(body.child),
    );
    response.status(result.created ? 201 : 200);
    return familyBranchView(result.branch);
  }

  @Post(':familyBranchId/children')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Add a child to a particular family branch' })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiOkResponse({ type: FamilyBranchDto })
  @ApiCreatedResponse({ type: FamilyBranchDto })
  async addChild(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('familyBranchId', ParseUUIDPipe) branchId: string,
    @Headers('Idempotency-Key') key: string,
    @Body() body: FamilyMemberInputDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.branches.addChild(
      req.user.id,
      animalId,
      key,
      branchId,
      member(body),
    );
    response.status(result.created ? 201 : 200);
    return familyBranchView(result.branch);
  }

  @Post(':familyBranchId/partner')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'Fill the open partner slot in a family branch using manual details or an owned animal',
    description:
      'When a registered child is supplied for manual parent creation, the branch may return pendingPartner until other tutors approve.',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiOkResponse({ type: FamilyBranchDto })
  @ApiCreatedResponse({ type: FamilyBranchDto })
  async complete(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('familyBranchId', ParseUUIDPipe) branchId: string,
    @Headers('Idempotency-Key') key: string,
    @Body() body: CompleteFamilyPartnerDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.branches.completePartner(
      req.user.id,
      animalId,
      key,
      branchId,
      member(body),
      body.childAnimalId,
    );
    response.status(result.created ? 201 : 200);
    return familyBranchView(result.branch);
  }
}

@ApiTags('animal-genealogy')
@Controller('animal-ownership-history/:periodId/genealogy/family-branches')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
export class AnimalFamilyBranchHistoryController {
  constructor(private readonly branches: AnimalFamilyBranches) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: FamilyBranchHistoryDto })
  @ApiOperation({
    summary: 'List family branches as of the end of an ownership period',
  })
  list(
    @Request() req: AuthenticatedRequest,
    @Param('periodId', ParseUUIDPipe) periodId: string,
    @Query() page: AnimalGenealogyPageDto,
  ) {
    return this.branches.historical(
      req.user.id,
      periodId,
      page.limit,
      page.cursor,
    );
  }
}
