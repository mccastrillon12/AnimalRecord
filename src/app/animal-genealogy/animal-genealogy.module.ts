import { Module } from '@nestjs/common';
import { AnimalGenealogy } from '../../context/animal-genealogy/application/animal-genealogy';
import { ManualRelativePhotos } from '../../context/animal-genealogy/application/manual-relative-photos';
import { MANUAL_RELATIVE_STORE } from '../../context/animal-genealogy/domain/manual-relative';
import { MANUAL_PHOTO_STORAGE } from '../../context/animal-genealogy/domain/manual-relative-photo';
import { AwsManualPhotoStorage } from '../../context/animal-genealogy/infrastructure/aws-manual-photo-storage';
import { MongoManualRelatives } from '../../context/animal-genealogy/infrastructure/mongo-manual-relatives';
import { EnvironmentConfigModule } from '../../context/shared/infrastructure/config/environment/environment.module';
import { AnimalModule } from '../animal/animal.module';
import { AuthModule } from '../auth/auth.module';
import { AnimalGenealogyController } from './animal-genealogy.controller';
import { ManualRelativePhotoController } from './manual-relative-photo.controller';

@Module({
  imports: [AnimalModule, AuthModule, EnvironmentConfigModule],
  controllers: [AnimalGenealogyController, ManualRelativePhotoController],
  providers: [
    AnimalGenealogy,
    ManualRelativePhotos,
    { provide: MANUAL_RELATIVE_STORE, useClass: MongoManualRelatives },
    { provide: MANUAL_PHOTO_STORAGE, useClass: AwsManualPhotoStorage },
  ],
})
export class AnimalGenealogyModule {}
