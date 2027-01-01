import { Configuration } from "@monkeytype/schemas/configuration";

/** The server's settings for the app: everything between people is off. */
export const configuration: Configuration = {
  maintenance: false,
  dev: { responseSlowdownMs: 0 },
  results: {
    savingEnabled: true,
    objectHashCheckEnabled: false,
    filterPresets: { enabled: true, maxPresetsPerUser: 100 },
    limits: { regularUser: 1_000_000, premiumUser: 1_000_000 },
    maxBatchSize: 1000,
    savedEventLog: { enabled: false, required: false, minWpm: 0, keys: [] },
  },
  quotes: {
    reporting: { enabled: false, maxReports: 0, contentReportLimit: 0 },
    submissionsEnabled: false,
    maxFavorites: 1000,
  },
  admin: { endpointsEnabled: false },
  apeKeys: {
    endpointsEnabled: false,
    acceptKeys: false,
    maxKeysPerUser: 0,
    apeKeyBytes: 0,
    apeKeySaltRounds: 0,
  },
  users: {
    signUp: false,
    lastHashesCheck: { enabled: false, maxHashes: 0 },
    discordIntegration: { enabled: false },
    autoBan: { enabled: false, maxCount: 0, maxHours: 0 },
    profiles: { enabled: false },
    xp: {
      enabled: false,
      funboxBonus: 0,
      gainMultiplier: 0,
      maxDailyBonus: 0,
      minDailyBonus: 0,
      streak: { enabled: false, maxStreakDays: 0, maxStreakMultiplier: 0 },
    },
    inbox: { enabled: false, maxMail: 0 },
    // shows the activity of past years
    premium: { enabled: true },
  },
  rateLimiting: {
    badAuthentication: { enabled: false, penalty: 0, flaggedStatusCodes: [] },
  },
  dailyLeaderboards: {
    enabled: false,
    maxResults: 0,
    leaderboardExpirationTimeInDays: 0,
    validModeRules: [],
    scheduleRewardsModeRules: [],
    topResultsToAnnounce: 1,
    xpRewardBrackets: [],
  },
  leaderboards: {
    minTimeTyping: 0,
    weeklyXp: {
      enabled: false,
      expirationTimeInDays: 0,
      xpRewardBrackets: [],
    },
  },
  connections: { enabled: false, maxPerUser: 0 },
};
