export const beginningPoll = {
  slug: "the-beginning",
  sessionNumber: 1,
  key: "starting-point-v1",
  question: "What would you most like to get out of today?",
  options: [
    "Practical ideas for preparing",
    "Getting to know other dads",
    "Ideas for supporting my partner",
    "Knowing where to find support",
  ],
} as const;

export function getSessionPoll(slug: string) {
  return slug === beginningPoll.slug ? beginningPoll : undefined;
}

export const groupCodePattern = /^[0-9a-f]{10}$/;
export const pollIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
