import { Controller, Get, Header, Module, Res } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Response } from 'express';
import { join } from 'node:path';

@ApiExcludeController()
@Controller('privacidad')
export class PrivacyController {
  @Get()
  @Header('Cache-Control', 'public, max-age=0, must-revalidate')
  @Header('X-Content-Type-Options', 'nosniff')
  @Header('Referrer-Policy', 'no-referrer')
  @Header(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
  )
  page(@Res() response: Response) {
    response.sendFile(join(__dirname, 'privacidad.html'));
  }
}

@Module({ controllers: [PrivacyController] })
export class PrivacyModule {}
