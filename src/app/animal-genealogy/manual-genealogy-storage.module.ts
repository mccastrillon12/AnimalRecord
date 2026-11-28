import { Module } from '@nestjs/common';
import { ManualGenealogyTransfer } from '../../context/animal-genealogy/application/manual-genealogy-transfer';
import { MANUAL_GENEALOGY_HISTORY } from '../../context/animal-genealogy/domain/manual-genealogy-history';
import { MANUAL_RELATIVE_STORE } from '../../context/animal-genealogy/domain/manual-relative';
import { MANUAL_PHOTO_STORAGE } from '../../context/animal-genealogy/domain/manual-relative-photo';
import { REGISTERED_GENEALOGY } from '../../context/animal-genealogy/domain/registered-genealogy';
import { AwsManualPhotoStorage } from '../../context/animal-genealogy/infrastructure/aws-manual-photo-storage';
import { MongoManualRelatives } from '../../context/animal-genealogy/infrastructure/mongo-manual-relatives';
import { MongoRegisteredGenealogy } from '../../context/animal-genealogy/infrastructure/mongo-registered-genealogy';
import { EnvironmentConfigModule } from '../../context/shared/infrastructure/config/environment/environment.module';

@Module({
  imports: [EnvironmentConfigModule],
  providers: [
    ManualGenealogyTransfer,
    MongoManualRelatives,
    MongoRegisteredGenealogy,
    { provide: REGISTERED_GENEALOGY, useExisting: MongoRegisteredGenealogy },
    { provide: MANUAL_RELATIVE_STORE, useExisting: MongoManualRelatives },
    { provide: MANUAL_GENEALOGY_HISTORY, useExisting: MongoManualRelatives },
    { provide: MANUAL_PHOTO_STORAGE, useClass: AwsManualPhotoStorage },
  ],
  exports: [
    ManualGenealogyTransfer,
    MongoManualRelatives,
    MANUAL_RELATIVE_STORE,
    MANUAL_GENEALOGY_HISTORY,
    MANUAL_PHOTO_STORAGE,
    MongoRegisteredGenealogy,
    REGISTERED_GENEALOGY,
  ],
})
export class ManualGenealogyStorageModule {}
