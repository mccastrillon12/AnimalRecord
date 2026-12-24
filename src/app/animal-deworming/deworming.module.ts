import { Module } from '@nestjs/common';
import { MongoDeworming } from '../../context/animal-deworming/mongo-deworming';
import { AwsManualPhotoStorage } from '../../context/animal-genealogy/infrastructure/aws-manual-photo-storage';
import { EnvironmentConfigModule } from '../../context/shared/infrastructure/config/environment/environment.module';
import { AnimalWeightStorageModule } from '../animal/animal-weight-storage.module';
import { AnimalModule } from '../animal/animal.module';
import { AuthModule } from '../auth/auth.module';
import { CatalogsModule } from '../catalogs/catalogs.module';
import {
  DewormingController,
  HistoricalDewormingController,
} from './deworming.controller';
import { DewormingReminderRunner } from './deworming-reminder-runner';
import { CalendarStorageModule } from '../calendar/calendar.module';

@Module({
  imports: [
    EnvironmentConfigModule,
    AnimalWeightStorageModule,
    CalendarStorageModule,
  ],
  providers: [MongoDeworming, AwsManualPhotoStorage],
  exports: [MongoDeworming],
})
export class DewormingStorageModule {}

@Module({
  imports: [AnimalModule, AuthModule, CatalogsModule, DewormingStorageModule],
  controllers: [DewormingController, HistoricalDewormingController],
  providers: [DewormingReminderRunner],
})
export class DewormingModule {}
