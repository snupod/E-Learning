import type { Document } from 'mongoose';
/** DTO presenters accept either hydrated documents or lean read results. */
export type ReadDocument<T extends Document> = Omit<T, keyof Document> & {
  _id: T['_id'];
};
