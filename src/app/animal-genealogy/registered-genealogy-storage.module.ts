import { Module } from '@nestjs/common';
import { GENEALOGY_REQUESTS } from '../../context/animal-genealogy/domain/genealogy-request';
import { FAMILY_BRANCH_STORE } from '../../context/animal-genealogy/domain/family-branch';
import { MANUAL_GENEALOGY_HISTORY } from '../../context/animal-genealogy/domain/manual-genealogy-history';
import { MANUAL_RELATIVE_STORE } from '../../context/animal-genealogy/domain/manual-relative';
import { REGISTERED_GENEALOGY } from '../../context/animal-genealogy/domain/registered-genealogy';
import { MongoGenealogyRequests } from '../../context/animal-genealogy/infrastructure/mongo-genealogy-requests';
import { MongoRegisteredGenealogy } from '../../context/animal-genealogy/infrastructure/mongo-registered-genealogy';
import { MongoFamilyBranches } from '../../context/animal-genealogy/infrastructure/mongo-family-branches';
import { MongoManualRelatives } from '../../context/animal-genealogy/infrastructure/mongo-manual-relatives';

@Module({
  providers: [
    MongoRegisteredGenealogy,
    MongoGenealogyRequests,
    MongoFamilyBranches,
    MongoManualRelatives,
    { provide: REGISTERED_GENEALOGY, useExisting: MongoRegisteredGenealogy },
    { provide: GENEALOGY_REQUESTS, useExisting: MongoGenealogyRequests },
    { provide: FAMILY_BRANCH_STORE, useExisting: MongoFamilyBranches },
    { provide: MANUAL_RELATIVE_STORE, useExisting: MongoManualRelatives },
    { provide: MANUAL_GENEALOGY_HISTORY, useExisting: MongoManualRelatives },
  ],
  exports: [
    MongoRegisteredGenealogy,
    MongoGenealogyRequests,
    MongoFamilyBranches,
    MongoManualRelatives,
    REGISTERED_GENEALOGY,
    GENEALOGY_REQUESTS,
    FAMILY_BRANCH_STORE,
    MANUAL_RELATIVE_STORE,
    MANUAL_GENEALOGY_HISTORY,
  ],
})
export class RegisteredGenealogyStorageModule {}
