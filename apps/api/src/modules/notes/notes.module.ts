import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Note, NoteSchema } from './note.schema.js';
import {
  Enrollment,
  EnrollmentsSchema,
} from '../enrollments/enrollments.schema.js';
import { Lecture, LecturesSchema } from '../courses/curriculum.schema.js';
import { NotesService } from './notes.service.js';
import { NotesController } from './notes.controller.js';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Note.name, schema: NoteSchema },
      { name: Enrollment.name, schema: EnrollmentsSchema },
      { name: Lecture.name, schema: LecturesSchema },
    ]),
  ],
  controllers: [NotesController],
  providers: [NotesService],
})
export class NotesModule {}
