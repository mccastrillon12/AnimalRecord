import { Module } from '@nestjs/common';
import { MongoSupportContact } from '../../context/support/mongo-support-contact';
import { AuthModule } from '../auth/auth.module';
import { UserModule } from '../user/user.module';
import { SupportContactController } from './support-contact.controller';

@Module({
  imports: [AuthModule, UserModule],
  controllers: [SupportContactController],
  providers: [MongoSupportContact],
})
export class SupportModule {}
