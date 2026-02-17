export interface StudentHandles {
  leetcode: string;
  atcoder: string;
  codeforces: string;
  hackerrank: string;
  github: string;
  skillrack: string;
  codechef: string;
}

export interface Student {
  id: number;
  name: string;
  handles: StudentHandles;
}

export interface LeetCodeData {
  total: number;
  easy: number;
  medium: number;
  hard: number;
}

export interface GitHubData {
  mergedPRs: number;
}

export interface CodeforcesData {
  solved: number;
}

export interface AtCoderData {
  solved: number;
}

export interface SkillrackData {
  solved: number;
  userInfo: any;
}

export interface CodeChefData {
  solved: number;
  rating: number;
  stars: number;
  contests: number;
}

export interface StudentData {
  leetcode: LeetCodeData;
  github: GitHubData;
  codeforces: CodeforcesData;
  atcoder: AtCoderData;
  skillrack: SkillrackData;
  codechef: CodeChefData;
  totalCP: number;
}

export interface StudentResult {
  id: number;
  name: string;
  handles: StudentHandles;
  data: StudentData;
  processingTime: number;
  timestamp: string;
}

export interface Config {
  RATE_LIMITS: {
    LEETCODE: number;
    GITHUB: number;
    CODEFORCES: number;
    ATCODER: number;
    SKILLRACK: number;
    CODECHEF: number;
  };
  RETRY: {
    MAX_ATTEMPTS: number;
    DELAY: number;
  };
  BATCH: {
    SIZE: number;
    DELAY: number;
  };
}
