// Demo and E2E seed data (#20). Pure: no database access here, so the rules can be unit-tested.
// Every row has a fixed id, so seeding twice updates the same rows instead of adding new ones.

// Fixed ids that the E2E specs depend on (E2E_HOST_ID default, report.spec.ts).
export const SEED_HOST_ID = "seed-host";
export const SEED_ACTIVITY_ID = "seeded-activity";

export type SeedCategory = "SPORTS" | "STUDY" | "FOOD" | "ARTS_CULTURE" | "OUTDOORS" | "GAMING" | "OTHER";

export type SeedUser = {
  id: string;
  email: string;
  name: string;
  role: "USER" | "ADMIN";
  status: "ACTIVE" | "SUSPENDED";
  major: string | null;
  gradYear: number | null;
  interests: string[];
};

export type SeedActivity = {
  id: string;
  hostId: string;
  title: string;
  description: string;
  category: SeedCategory;
  startTime: Date;
  location: string;
  capacity: number;
  status: "OPEN" | "FULL" | "CANCELLED" | "COMPLETED";
};

export type SeedJoinRequest = {
  id: string;
  activityId: string;
  userId: string;
  message: string | null;
  status: "PENDING" | "APPROVED" | "DECLINED" | "WITHDRAWN";
};

export type SeedMessage = { id: string; activityId: string; senderId: string; body: string };

export type SeedReport = {
  id: string;
  reporterId: string;
  targetType: "ACTIVITY" | "USER";
  targetId: string;
  reason: "SPAM" | "HARASSMENT" | "UNSAFE" | "OTHER";
  details: string | null;
  status: "OPEN" | "DISMISSED" | "ACTIONED";
  resolvedById: string | null;
};

export type SeedData = {
  users: SeedUser[];
  activities: SeedActivity[];
  joinRequests: SeedJoinRequest[];
  messages: SeedMessage[];
  reports: SeedReport[];
};

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

const ADMIN = "seed-admin";
const STUDENT = "seed-student";
const REPORTED = "seed-reported";
const SUSPENDED = "seed-suspended";
const PRIYA = "seed-priya";
const LEO = "seed-leo";
const JORDAN = "seed-jordan";
const AMARA = "seed-amara";
const ETHAN = "seed-ethan";

const STUDY_GROUP = "seed-activity-study-group";
const RAMEN_RUN = "seed-activity-ramen-run";
const MUSEUM_NIGHT = "seed-activity-museum-night";
const SUNRISE_HIKE = "seed-activity-sunrise-hike";
const GAME_NIGHT = "seed-activity-game-night";
const THRIFT_RUN = "seed-activity-thrift-run";
const RIVER_RUN = "seed-activity-river-run";
const TEXTBOOK_SALE = "seed-activity-textbook-sale";
const CHEM_REVIEW = "seed-activity-chem-review";

function buildUsers(year: number): SeedUser[] {
  const student = (
    id: string,
    email: string,
    name: string,
    major: string,
    yearsLeft: number,
    interests: string[],
    status: SeedUser["status"] = "ACTIVE",
  ): SeedUser => ({ id, email, name, role: "USER", status, major, gradYear: year + yearsLeft, interests });

  return [
    { id: ADMIN, email: "admin@northeastern.edu", name: "Alex Admin", role: "ADMIN", status: "ACTIVE", major: null, gradYear: null, interests: [] },
    student(SEED_HOST_ID, "maya.chen@northeastern.edu", "Maya Chen", "Computer Science", 2, ["Basketball", "Algorithms", "Ramen"]),
    student(STUDENT, "student@northeastern.edu", "Sam Lee", "Biology", 3, ["Museums", "Hiking"]),
    student(REPORTED, "reported@northeastern.edu", "Riley Brooks", "Business Administration", 1, ["Running"]),
    student(SUSPENDED, "suspended@northeastern.edu", "Casey Hart", "Economics", 2, ["Poker"], "SUSPENDED"),
    student(PRIYA, "priya.patel@northeastern.edu", "Priya Patel", "Mechanical Engineering", 1, ["Food", "Basketball", "Hiking"]),
    student(LEO, "leo.martinez@northeastern.edu", "Leo Martinez", "Art + Design", 4, ["Painting", "Museums", "Ramen"]),
    student(JORDAN, "jordan.kim@northeastern.edu", "Jordan Kim", "Game Design", 2, ["Smash Bros", "Board games"]),
    student(AMARA, "amara.okafor@northeastern.edu", "Amara Okafor", "Chemistry", 3, ["Hiking", "Chemistry", "Food"]),
    student(ETHAN, "ethan.nguyen@northeastern.edu", "Ethan Nguyen", "Data Science", 0, ["Thrifting", "Gaming"]),
  ];
}

function buildActivities(now: Date): SeedActivity[] {
  const dayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  // Hours are UTC: 22:00 UTC is 5 pm in Boston in winter.
  const at = (days: number, hourUtc: number) => new Date(dayStart + days * DAY_MS + hourUtc * HOUR_MS);
  // Three hours from now, on the hour, so there is always something for the "Today" filter.
  const laterToday = new Date(Math.ceil(now.getTime() / HOUR_MS) * HOUR_MS + 3 * HOUR_MS);

  const activity = (
    id: string,
    hostId: string,
    category: SeedCategory,
    title: string,
    description: string,
    location: string,
    startTime: Date,
    capacity: number,
    status: SeedActivity["status"] = "OPEN",
  ): SeedActivity => ({ id, hostId, category, title, description, location, startTime, capacity, status });

  return [
    activity(SEED_ACTIVITY_ID, SEED_HOST_ID, "SPORTS", "Pickup basketball at Marino",
      "Casual 4v4, all levels welcome. We rotate teams every game.", "Marino Center, court 2", at(1, 22), 8),
    activity(STUDY_GROUP, SEED_HOST_ID, "STUDY", "CS 3000 problem set study group",
      "Working through this week's problem set together. Bring your attempts.", "Snell Library, room 210", at(2, 23), 5),
    activity(RAMEN_RUN, PRIYA, "FOOD", "Ramen run in Chinatown",
      "Walking over together after class. Splitting a table for four.", "Meet at the Ruggles T stop", at(2, 23), 4, "FULL"),
    activity(MUSEUM_NIGHT, LEO, "ARTS_CULTURE", "MFA student night: Impressionist gallery",
      "Free entry with a student ID. We'll start in the Impressionist rooms.", "Museum of Fine Arts, main entrance", at(4, 22), 6),
    activity(SUNRISE_HIKE, AMARA, "OUTDOORS", "Blue Hills sunrise hike",
      "About 3 miles round trip. Carpooling from campus, wear warm layers.", "Curry Student Center, front steps", at(6, 11), 10),
    activity(GAME_NIGHT, JORDAN, "GAMING", "Smash Bros tournament night",
      "Bracket starts once eight people are in. Controllers provided.", "West Village H, lounge", laterToday, 12),
    activity(THRIFT_RUN, ETHAN, "OTHER", "Thrift store run in Allston",
      "Checking a few thrift stores for winter jackets.", "Green Line, Northeastern stop", at(3, 19), 3),
    activity(RIVER_RUN, REPORTED, "SPORTS", "Charles River 5K run",
      "Easy pace loop along the Esplanade.", "Mass Ave bridge, Boston side", at(5, 12), 6),
    activity(TEXTBOOK_SALE, REPORTED, "FOOD", "Free snacks, cheap textbooks, DM me",
      "Snacks are free if you buy a textbook. Message me first.", "Online", at(1, 18), 4),
    activity(CHEM_REVIEW, AMARA, "STUDY", "Organic chem midterm review",
      "Cancelled: the professor moved the midterm.", "Egan Research Center, lobby", at(2, 21), 6, "CANCELLED"),
  ];
}

function buildJoinRequests(): SeedJoinRequest[] {
  const request = (
    activityId: string,
    userId: string,
    status: SeedJoinRequest["status"],
    message: string | null = null,
  ): SeedJoinRequest => ({ id: `seed-req-${activityId.replace("seed-activity-", "")}-${userId.replace("seed-", "")}`, activityId, userId, status, message });

  return [
    request(SEED_ACTIVITY_ID, PRIYA, "APPROVED", "I can bring a ball."),
    request(SEED_ACTIVITY_ID, LEO, "APPROVED"),
    request(SEED_ACTIVITY_ID, JORDAN, "PENDING", "First time playing in a while, is that okay?"),
    request(STUDY_GROUP, STUDENT, "APPROVED", "Taking CS 3000 this term too."),
    request(STUDY_GROUP, AMARA, "PENDING", "Could use help with dynamic programming."),
    request(STUDY_GROUP, ETHAN, "PENDING"),
    request(STUDY_GROUP, REPORTED, "PENDING", "Can I join late?"),
    request(RAMEN_RUN, SEED_HOST_ID, "APPROVED"),
    request(RAMEN_RUN, LEO, "APPROVED", "Ramen is my favourite."),
    request(RAMEN_RUN, AMARA, "APPROVED"),
    request(MUSEUM_NIGHT, STUDENT, "APPROVED"),
    request(MUSEUM_NIGHT, ETHAN, "DECLINED"),
    request(MUSEUM_NIGHT, JORDAN, "WITHDRAWN"),
    request(SUNRISE_HIKE, PRIYA, "APPROVED", "I have space for two in my car."),
    request(SUNRISE_HIKE, STUDENT, "PENDING", "Is it okay for beginners?"),
    request(GAME_NIGHT, ETHAN, "APPROVED"),
    request(GAME_NIGHT, REPORTED, "APPROVED"),
  ];
}

function buildMessages(): SeedMessage[] {
  const message = (id: string, activityId: string, senderId: string, body: string): SeedMessage => ({
    id: `seed-msg-${id}`,
    activityId,
    senderId,
    body,
  });

  return [
    message("basketball-1", SEED_ACTIVITY_ID, SEED_HOST_ID, "Meet at court 2. Bring water!"),
    message("basketball-2", SEED_ACTIVITY_ID, PRIYA, "I'll bring a ball."),
    message("basketball-3", SEED_ACTIVITY_ID, LEO, "See you there."),
    message("study-1", STUDY_GROUP, SEED_HOST_ID, "We're in room 210, second floor."),
    message("study-2", STUDY_GROUP, STUDENT, "Thanks! Bringing my notes."),
    message("ramen-1", RAMEN_RUN, PRIYA, "Meeting at the Ruggles T stop at 6."),
    message("ramen-2", RAMEN_RUN, AMARA, "Can't wait."),
    message("museum-1", MUSEUM_NIGHT, LEO, "Free after 4 pm with your student ID."),
    message("museum-2", MUSEUM_NIGHT, STUDENT, "Count me in."),
    message("games-1", GAME_NIGHT, JORDAN, "Bring your own controller if you have one."),
    message("games-2", GAME_NIGHT, ETHAN, "GG in advance."),
  ];
}

function buildReports(): SeedReport[] {
  return [
    {
      id: "seed-report-textbook-spam",
      reporterId: PRIYA,
      targetType: "ACTIVITY",
      targetId: TEXTBOOK_SALE,
      reason: "SPAM",
      details: "Looks like an ad for selling textbooks, not an activity.",
      status: "OPEN",
      resolvedById: null,
    },
    {
      id: "seed-report-riley-harassment",
      reporterId: STUDENT,
      targetType: "USER",
      targetId: REPORTED,
      reason: "HARASSMENT",
      details: "Sent rude messages after I didn't join their run.",
      status: "OPEN",
      resolvedById: null,
    },
    {
      id: "seed-report-river-run-dismissed",
      reporterId: LEO,
      targetType: "ACTIVITY",
      targetId: RIVER_RUN,
      reason: "OTHER",
      details: "The meeting spot seemed wrong.",
      status: "DISMISSED",
      resolvedById: ADMIN,
    },
  ];
}

export function buildSeedData(now: Date): SeedData {
  return {
    users: buildUsers(now.getUTCFullYear()),
    activities: buildActivities(now),
    joinRequests: buildJoinRequests(),
    messages: buildMessages(),
    reports: buildReports(),
  };
}
