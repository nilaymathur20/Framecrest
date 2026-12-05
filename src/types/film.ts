export type Film = {
  id: string;
  slug: string;
  title: string;
  status: "upcoming" | "released";
  type: string | null;
  director: string | null;
  writer: string | null;
  genres: string[];
  releaseYear: number | null;
  cast: string[];
  description: string;
  thumbnail1: string;
  thumbnail2: string | null;
  trailerUrl: string | null;
  watchUrl: string | null;
  published: boolean;
  // Featured on the home-page hero (one at a time).
  reviewsEnabled?: boolean;
  moderationMode?: "INHERIT" | "OPEN" | "APPROVE";
  ratingCount?: number;
  ratingSum?: number;
  ratingDist?: unknown;
  featured: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
};

export type About = {
  heading?: string;
  id: string;
  founderName: string;
  role: string;
  body: string;
  quote: string;
  photoUrl: string | null;
  updatedAt: string;
};

export type Settings = {
  tagline?: string;
  contactEmail: string | null;
  socialLinks: Record<string, string>;
};

export type Message = {
  id: string;
  name: string;
  email: string;
  subject: string | null;
  message: string;
  read: boolean;
  createdAt: string;
};