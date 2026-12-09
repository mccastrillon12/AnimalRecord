import { Module } from '@nestjs/common';
import { MongoAnimalSharing } from '../../context/animal-sharing/mongo-animal-sharing';
import { AnimalModule } from '../animal/animal.module';
import { AuthModule } from '../auth/auth.module';
import { CatalogsModule } from '../catalogs/catalogs.module';
import { UserModule } from '../user/user.module';
import {
  AnimalSharingController,
  PublicAnimalSharingController,
} from './animal-sharing.controller';

@Module({
  imports: [AnimalModule, AuthModule, CatalogsModule, UserModule],
  controllers: [AnimalSharingController, PublicAnimalSharingController],
  providers: [MongoAnimalSharing],
})
export class AnimalSharingModule {}
