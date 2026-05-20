import { Module } from '@nestjs/common';
import { ImportsController, AdminImportsController } from './imports.controller';
import { ImportsService } from './imports.service';
import { ImportParserService } from './import-parser.service';
import { MediaModule } from '../media/media.module';

@Module({
  imports: [MediaModule],
  controllers: [ImportsController, AdminImportsController],
  providers: [ImportsService, ImportParserService],
  exports: [ImportsService],
})
export class ImportsModule {}
