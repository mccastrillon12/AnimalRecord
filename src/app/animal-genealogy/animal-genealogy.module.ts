import { Module } from '@nestjs/common';
import { AnimalFamilyBranches } from '../../context/animal-genealogy/application/animal-family-branches';
import { AnimalGenealogy } from '../../context/animal-genealogy/application/animal-genealogy';
import { ConnectedGenealogy } from '../../context/animal-genealogy/application/connected-genealogy';
import { GenealogyRequests } from '../../context/animal-genealogy/application/genealogy-requests';
import { ManualGenealogyHistoryReader } from '../../context/animal-genealogy/application/manual-genealogy-history';
import { ManualRelativePhotos } from '../../context/animal-genealogy/application/manual-relative-photos';
import { ManualRelativeDetails } from '../../context/animal-genealogy/application/manual-relative-details';
import { RegisteredGenealogy } from '../../context/animal-genealogy/application/registered-genealogy';
import { AnimalModule } from '../animal/animal.module';
import { AuthModule } from '../auth/auth.module';
import { UserModule } from '../user/user.module';
import { AnimalGenealogyController } from './animal-genealogy.controller';
import {
  AnimalFamilyBranchesController,
  AnimalFamilyBranchHistoryController,
  FamilyChildRequestsController,
  FamilyCompletionRequestsController,
  FamilyPartnerRequestsController,
  FirstParentRequestsController,
} from './animal-family-branches.controller';
import { ConnectedGenealogyController } from './connected-genealogy.controller';
import { GenealogyRequestsController } from './genealogy-requests.controller';
import { GenealogyRequestExpirationRunner } from './genealogy-request-expiration.runner';
import { ManualGenealogyHistoryController } from './manual-genealogy-history.controller';
import { ManualGenealogyStorageModule } from './manual-genealogy-storage.module';
import { ManualRelativePhotoController } from './manual-relative-photo.controller';
import { RegisteredGenealogyController } from './registered-genealogy.controller';

@Module({
  imports: [AnimalModule, AuthModule, UserModule, ManualGenealogyStorageModule],
  controllers: [
    AnimalGenealogyController,
    AnimalFamilyBranchesController,
    AnimalFamilyBranchHistoryController,
    ConnectedGenealogyController,
    FamilyChildRequestsController,
    FamilyCompletionRequestsController,
    FamilyPartnerRequestsController,
    FirstParentRequestsController,
    GenealogyRequestsController,
    ManualRelativePhotoController,
    ManualGenealogyHistoryController,
    RegisteredGenealogyController,
  ],
  providers: [
    AnimalGenealogy,
    AnimalFamilyBranches,
    ConnectedGenealogy,
    GenealogyRequests,
    GenealogyRequestExpirationRunner,
    ManualRelativePhotos,
    ManualRelativeDetails,
    ManualGenealogyHistoryReader,
    RegisteredGenealogy,
  ],
})
export class AnimalGenealogyModule {}
