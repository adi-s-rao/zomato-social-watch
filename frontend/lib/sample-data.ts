import { type Post } from "../components/dashboard/post-card"

export const samplePosts: Post[] = [
  {
    id: "1",
    score: 9.2,
    severity: "critical",
    category: "food_safety",
    categoryLabel: "Food Safety & Health",
    source: "r/bangalore",
    engagement: "↑847",
    timeAgo: "2h ago",
    content:
      "Zomato delivered food that gave my entire family food poisoning. The restaurant is still active on the app. This is unacceptable...",
    location: "Bengaluru",
    authorType: "Consumer",
    reasoning:
      "Food safety allegation with identifiable restaurant, viral velocity (↑847 in 2h), no Zomato response detected. Compliance review required.",
    actions: {
      slackAlerted: "2:31 PM",
      sheetsLogged: true,
    },
  },
  {
    id: "2",
    score: 7.8,
    severity: "high",
    category: "viral_negative",
    categoryLabel: "Viral Negative Narrative",
    source: "Reddit r/india",
    engagement: "↑423",
    timeAgo: "1h ago",
    content:
      "Thread: Why I stopped using Zomato after 4 years [12 comments]",
    location: "Unknown",
    authorType: "Consumer",
    reasoning:
      "Systemic framing + thread format signals viral potential. No explicit demand but narrative risk is high.",
    actions: {
      sheetsLogged: true,
    },
  },
  {
    id: "3",
    score: 7.2,
    severity: "high",
    category: "partner_conflict",
    categoryLabel: "Restaurant / Partner Conflict",
    source: "Google News · Inc42",
    engagement: "",
    timeAgo: "3h ago",
    content:
      "NRAI raises concerns over Zomato's new commission structure...",
    location: "National",
    authorType: "Journalist",
    reasoning:
      "Industry body statement, not individual complaint. Media pickup likely. Partner Success + Legal to review.",
    actions: {
      sheetsLogged: true,
    },
  },
  {
    id: "4",
    score: 6.5,
    severity: "high",
    category: "agent_misconduct",
    categoryLabel: "Agent Misconduct",
    source: "Play Store",
    engagement: "⭐",
    timeAgo: "4h ago",
    content:
      "Delivery guy was extremely rude and refused to come up to my floor. When I complained, he started shouting...",
    location: "Mumbai",
    authorType: "Consumer",
    reasoning:
      "Delivery partner behavior complaint with specific incident. Requires fleet operations review.",
    actions: {
      sheetsLogged: true,
    },
  },
  {
    id: "5",
    score: 6.1,
    severity: "medium",
    category: "app_crisis",
    categoryLabel: "App Crisis",
    source: "App Store",
    engagement: "⭐⭐",
    timeAgo: "5h ago",
    content:
      "App keeps crashing whenever I try to apply a coupon. Lost my 50% discount because of this bug!",
    location: "Delhi",
    authorType: "Consumer",
    reasoning:
      "Technical issue with monetary impact. Engineering team needs awareness. Single incident, moderate priority.",
    actions: {
      sheetsLogged: true,
    },
  },
]

export const rawPosts: Post[] = [
  {
    id: "r1",
    score: 2.1,
    severity: "noise",
    category: "noise",
    categoryLabel: "Noise",
    source: "r/india",
    engagement: "↑2",
    timeAgo: "5h ago",
    content:
      "lol zomato delivered my pizza in 45 min as usual 😂",
    location: "Unknown",
    authorType: "Consumer",
    reasoning:
      "Sarcastic framing (😂 emoji), no explicit demand, single low-engagement post, no distress signals, below velocity threshold.",
    actions: {},
  },
  {
    id: "r2",
    score: 5.2,
    severity: "low",
    category: "competitor",
    categoryLabel: "Competitor",
    source: "Play Store",
    engagement: "⭐⭐",
    timeAgo: "3h ago",
    content:
      "Switched to Swiggy, much better experience",
    location: "Unknown",
    authorType: "Consumer",
    reasoning:
      "Single complaint, no engagement, generic framing.",
    actions: {},
  },
  {
    id: "r3",
    score: 3.5,
    severity: "low",
    category: "noise",
    categoryLabel: "Noise",
    source: "YouTube",
    engagement: "23 views",
    timeAgo: "8h ago",
    content:
      "Trying out Zomato Pro for the first time! Let's see how it goes...",
    location: "Chennai",
    authorType: "Influencer",
    reasoning:
      "Neutral/positive framing, no complaint detected, low engagement video.",
    actions: {},
  },
]
