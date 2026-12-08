import { Module } from '@nestjs/common';
import { MongoAnimalWeights } from '../../context/animal-weight/infrastructure/mongo-animal-weights';

@Module({ providers: [MongoAnimalWeights], exports: [MongoAnimalWeights] })
export class AnimalWeightStorageModule {}
