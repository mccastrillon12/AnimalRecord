import { Module } from '@nestjs/common';
import { AnimalGenealogy } from '../../context/animal-genealogy/application/animal-genealogy';
import { MANUAL_RELATIVE_STORE } from '../../context/animal-genealogy/domain/manual-relative';
import { MongoManualRelatives } from '../../context/animal-genealogy/infrastructure/mongo-manual-relatives';
import { AnimalModule } from '../animal/animal.module';
import { AuthModule } from '../auth/auth.module';
import { AnimalGenealogyController } from './animal-genealogy.controller';

@Module({
  imports: [AnimalModule, AuthModule],
  controllers: [AnimalGenealogyController],
  providers: [
    AnimalGenealogy,
    { provide: MANUAL_RELATIVE_STORE, useClass: MongoManualRelatives },
  ],
})
export class AnimalGenealogyModule {}
