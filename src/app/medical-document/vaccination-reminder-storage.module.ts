import { Module } from '@nestjs/common';
import { MongoVaccinationReminders } from '../../context/medical-document/infrastructure/persistence/mongo/mongo-vaccination-reminders';

@Module({
  providers: [MongoVaccinationReminders],
  exports: [MongoVaccinationReminders],
})
export class VaccinationReminderStorageModule {}
