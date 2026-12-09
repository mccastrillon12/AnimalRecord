import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';
import { validate as isUuid } from 'uuid';
import { MongoSupportContact } from '../../context/support/mongo-support-contact';
import { InvalidArgumentError } from '../../context/shared/domain/errors/InvalidArgumentError';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../shared/authenticated-request';

class SupportContactDto {
  @ApiProperty({ maxLength: 4000 })
  @IsString()
  @MaxLength(4000)
  message: string;
}

@ApiTags('support')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('support/contact')
export class SupportContactController {
  constructor(private readonly contact: MongoSupportContact) {}

  @Post()
  @HttpCode(200)
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  async send(
    @Request() request: AuthenticatedRequest,
    @Headers('idempotency-key') key: string | undefined,
    @Body() body: SupportContactDto,
  ) {
    if (!key || !isUuid(key))
      throw new InvalidArgumentError('Idempotency-Key must be a UUID');
    const message = body.message.trim();
    if (!message)
      throw new InvalidArgumentError('A contact message is required');
    await this.contact.send(request.user.id, key.toLowerCase(), message);
    return { status: 'SENT' };
  }
}
