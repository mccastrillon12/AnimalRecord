import { Module } from '@nestjs/common';
import { AnimalGenealogy } from '../../context/animal-genealogy/application/animal-genealogy';
import { ManualGenealogyHistoryReader } from '../../context/animal-genealogy/application/manual-genealogy-history';
import { ManualRelativePhotos } from '../../context/animal-genealogy/application/manual-relative-photos';
import { AnimalModule } from '../animal/animal.module';
import { AuthModule } from '../auth/auth.module';
import { AnimalGenealogyController } from './animal-genealogy.controller';
import { ManualGenealogyHistoryController } from './manual-genealogy-history.controller';
import { ManualGenealogyStorageModule } from './manual-genealogy-storage.module';
import { ManualRelativePhotoController } from './manual-relative-photo.controller';

@Module({
  imports: [AnimalModule, AuthModule, ManualGenealogyStorageModule],
  controllers: [
    AnimalGenealogyController,
    ManualRelativePhotoController,
    ManualGenealogyHistoryController,
  ],
  providers: [
    AnimalGenealogy,
    ManualRelativePhotos,
    ManualGenealogyHistoryReader,
  ],
})
export class AnimalGenealogyModule {}
