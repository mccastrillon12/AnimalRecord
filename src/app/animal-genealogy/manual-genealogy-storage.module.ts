import { Module } from '@nestjs/common';
import { ManualGenealogyTransfer } from '../../context/animal-genealogy/application/manual-genealogy-transfer';
import { GENEALOGY_REQUESTS } from '../../context/animal-genealogy/domain/genealogy-request';
import { MANUAL_GENEALOGY_HISTORY } from '../../context/animal-genealogy/domain/manual-genealogy-history';
import { MANUAL_RELATIVE_STORE } from '../../context/animal-genealogy/domain/manual-relative';
import { MANUAL_PHOTO_STORAGE } from '../../context/animal-genealogy/domain/manual-relative-photo';
import { REGISTERED_GENEALOGY } from '../../context/animal-genealogy/domain/registered-genealogy';
import { AwsManualPhotoStorage } from '../../context/animal-genealogy/infrastructure/aws-manual-photo-storage';
import { MongoManualRelatives } from '../../context/animal-genealogy/infrastructure/mongo-manual-relatives';
import { MongoGenealogyRequests } from '../../context/animal-genealogy/infrastructure/mongo-genealogy-requests';
import { MongoRegisteredGenealogy } from '../../context/animal-genealogy/infrastructure/mongo-registered-genealogy';
import { EnvironmentConfigModule } from '../../context/shared/infrastructure/config/environment/environment.module';

@Module({
  imports: [EnvironmentConfigModule],
  providers: [
    ManualGenealogyTransfer,
    MongoManualRelatives,
    MongoGenealogyRequests,
    { provide: GENEALOGY_REQUESTS, useExisting: MongoGenealogyRequests },
    MongoRegisteredGenealogy,
    { provide: REGISTERED_GENEALOGY, useExisting: MongoRegisteredGenealogy },
    { provide: MANUAL_RELATIVE_STORE, useExisting: MongoManualRelatives },
    { provide: MANUAL_GENEALOGY_HISTORY, useExisting: MongoManualRelatives },
    { provide: MANUAL_PHOTO_STORAGE, useClass: AwsManualPhotoStorage },
  ],
  exports: [
    MongoGenealogyRequests,
    GENEALOGY_REQUESTS,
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
