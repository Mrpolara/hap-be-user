import { favorites } from '@/database/schema';

export type Favorite = typeof favorites.$inferSelect;

export type NewFavorite = typeof favorites.$inferInsert;
