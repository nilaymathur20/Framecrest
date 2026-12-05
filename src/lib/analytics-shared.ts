export const publicPages = ["/", "/films", "/contact", "/privacy", "/terms"] as const;
export const publicEvents = ["pageview", "film_open", "trailer_click", "watch_click", "contact_submit", "social_click", "filter_use", "about_view", "apply_open", "apply_submit", "review_start", "review_submit"] as const;
export const campaignSources = ["instagram", "youtube", "whatsapp", "facebook", "x", "linkedin", "newsletter", "google"] as const;
export const campaignMedia = ["social", "video", "email", "messaging", "search", "paid"] as const;

export type PublicEvent = typeof publicEvents[number];
