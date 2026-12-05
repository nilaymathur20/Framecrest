import type { Film } from "@/types/film";

const busStill = "/preview/bus.webp";

const sample: Film = {
  id: "preview-last-light",
  slug: "last-light",
  title: "Last Light",
  status: "upcoming",
  type: "Short Film",
  director: "Preview director",
  writer: "Preview writer",
  genres: ["Drama", "Mystery"],
  releaseYear: 2027,
  cast: ["Preview cast"],
  description:
    "On a desert road at dusk, a stranded passenger waits for the last bus. When its headlights finally appear, the driver knows a name the passenger hasn’t used in years.",
  thumbnail1: "/preview/road.webp",
  thumbnail2: busStill,
  trailerUrl: null,
  watchUrl: null,
  published: false,
  featured: true,
  sortOrder: 0,
  createdAt: "",
  updatedAt: "",
};

export const previewUpcoming = [sample];
export const previewReleased: Film[] = [
  {
    ...sample,
    id: "preview-night-service",
    slug: "night-service",
    title: "Night Service",
    status: "released",
    featured: false,
    genres: ["Drama"],
    description:
      "A driver prepares for the final run of a rural bus route and revisits the places he has passed every night for twenty years.",
    thumbnail1: busStill,
    thumbnail2: sample.thumbnail1,
  },
];
