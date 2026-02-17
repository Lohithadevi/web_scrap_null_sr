export const config = {
  RATE_LIMITS: {
    LEETCODE: 1000,
    GITHUB: 2000,
    CODEFORCES: 1500,
    ATCODER: 1000,
    SKILLRACK: 2000,
    CODECHEF: 1500
  },
  RETRY: {
    MAX_ATTEMPTS: 3,
    DELAY: 2000
  },
  BATCH: {
    SIZE: 1000,
    DELAY: 60000
  }
};
