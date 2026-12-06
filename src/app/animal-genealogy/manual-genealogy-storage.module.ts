import { Module } from '@nestjs/common';
import { ManualGenealogyTransfer } from '../../context/animal-genealogy/application/manual-genealogy-transfer';
import { MANUAL_PHOTO_STORAGE } from '../../context/animal-genealogy/domain/manual-relative-photo';
import { AwsManualPhotoStorage } from '../../context/animal-genealogy/infrastructure/aws-manual-photo-storage';
import { EnvironmentConfigModule } from '../../context/shared/infrastructure/config/environment/environment.module';
import { RegisteredGenealogyStorageModule } from './registered-genealogy-storage.module';

@Module({
  imports: [EnvironmentConfigModule, RegisteredGenealogyStorageModule],
  providers: [
    ManualGenealogyTransfer,
    { provide: MANUAL_PHOTO_STORAGE, useClass: AwsManualPhotoStorage },
  ],
  exports: [
    RegisteredGenealogyStorageModule,
    ManualGenealogyTransfer,
    MANUAL_PHOTO_STORAGE,
  ],
})
export class ManualGenealogyStorageModule {}
