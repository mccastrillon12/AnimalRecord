import { Module } from '@nestjs/common';
import { GENEALOGY_REQUESTS } from '../../context/animal-genealogy/domain/genealogy-request';
import { REGISTERED_GENEALOGY } from '../../context/animal-genealogy/domain/registered-genealogy';
import { MongoGenealogyRequests } from '../../context/animal-genealogy/infrastructure/mongo-genealogy-requests';
import { MongoRegisteredGenealogy } from '../../context/animal-genealogy/infrastructure/mongo-registered-genealogy';

@Module({
  providers: [
    MongoRegisteredGenealogy,
    MongoGenealogyRequests,
    { provide: REGISTERED_GENEALOGY, useExisting: MongoRegisteredGenealogy },
    { provide: GENEALOGY_REQUESTS, useExisting: MongoGenealogyRequests },
  ],
  exports: [
    MongoRegisteredGenealogy,
    MongoGenealogyRequests,
    REGISTERED_GENEALOGY,
    GENEALOGY_REQUESTS,
  ],
})
export class RegisteredGenealogyStorageModule {}
