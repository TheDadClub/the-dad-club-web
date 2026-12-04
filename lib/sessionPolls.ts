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

export const sessionPolls = [
  beginningPoll,
  {
    slug: "getting-ready",
    sessionNumber: 2,
    key: "getting-ready-v1",
    question: "What would help you feel more ready for the early days?",
    options: [
      "A plan for supporting my partner",
      "More realistic expectations",
      "Knowing who can help",
      "A better way to talk about what we need"
    ]
  },
  {
    slug: "finding-your-feet",
    sessionNumber: 3,
    key: "finding-your-feet-v1",
    question: "What would make the biggest difference for you right now?",
    options: [
      "Getting more rest",
      "Sharing the load",
      "Talking with others",
      "Finding time for myself"
    ]
  },
  {
    slug: "one-year-in",
    sessionNumber: 4,
    key: "one-year-in-v1",
    question: "What’s been the biggest surprise?",
    options: [
      "How much my sense of self changed",
      "How much planning happens behind the scenes",
      "How hard it is to switch off from work",
      "How different my relationships feel",
      "How easily time with mates disappears",
      "How much I’ve learned as a dad",
      "Something else"
    ]
  },
  {
    slug: "the-next-chapter",
    sessionNumber: 5,
    key: "the-next-chapter-v1",
    question: "What’s a small win from the last two years?",
    options: [
      "Getting out the door with everything",
      "Finding a routine that works for us",
      "Keeping my cool in a tricky moment",
      "Making more time to play together",
      "Asking for a hand when I needed one",
      "Discovering how much I’ve changed",
      "Something else"
    ]
  }
] as const;

export function getSessionPoll(slug: string) {
  return sessionPolls.find((poll) => poll.slug === (slug === "adjusting" ? "one-year-in" : slug));
}

export const groupCodePattern = /^[0-9a-f]{10}$/;
export const pollIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
