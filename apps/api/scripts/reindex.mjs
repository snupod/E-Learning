import { NestFactory } from '@nestjs/core';
import { AppModule } from '../dist/app.module.js';
import { SearchService } from '../dist/modules/search/search.service.js';
const app = await NestFactory.createApplicationContext(AppModule, {
  logger: ['warn', 'error'],
});
try {
  console.log(
    `Reindex selesai: ${await app.get(SearchService).reindexPublished()} kursus`,
  );
} finally {
  await app.close();
}
