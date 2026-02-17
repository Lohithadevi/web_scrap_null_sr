import axios from 'axios';
import * as fs from 'fs-extra';
import * as path from 'path';
import { Student, StudentResult, LeetCodeData, GitHubData, CodeforcesData, AtCoderData, SkillrackData, CodeChefData } from './types';
import { scrapeSkillRack } from './scrapers/skillrack-simple';
import { scrapeCodeChef } from './scrapers/codechef-simple';
import TokenManager from './utils/token-manager';

try {
    const envPath = path.join(__dirname, '../.env');
    if (fs.existsSync(envPath)) {
        const envContent = fs.readFileSync(envPath, 'utf8');
        envContent.split('\n').forEach(line => {
            const equalIndex = line.indexOf('=');
            if (equalIndex > 0) {
                const key = line.substring(0, equalIndex).trim();
                const value = line.substring(equalIndex + 1).trim();
                if (key && value) process.env[key] = value;
            }
        });
        console.log('✅ Environment variables loaded');
    }
} catch (error: any) {
    console.log('⚠️  Could not load .env file:', error.message);
}

const CONFIG = {
    BATCH_SIZE: 500,
    CONCURRENCY: 20,
    RETRY_ATTEMPTS: 3,
    RETRY_DELAY: 2000,
    CACHE_DURATION: 24 * 60 * 60 * 1000,
    GITHUB_PR_CACHE_DURATION: 7 * 24 * 60 * 60 * 1000,
    REQUEST_TIMEOUT: 15000,
    RATE_LIMITS: { LEETCODE: 600, GITHUB_PR: 800, CODEFORCES: 1200, ATCODER: 800, SKILLRACK: 1000, CODECHEF: 1200 },
    JITTER_RANGE: 500,
    BATCH_INTERVALS: { BETWEEN_BATCHES: 5000, BETWEEN_CHUNKS: 1000 },
    SESSION_BREAKS: { EVERY_N_USERS: 1000, BREAK_DURATION: 120000 }
};

class Cache {
    private cacheFile: string;
    private cache: Record<string, { data: any; timestamp: number }>;

    constructor() {
        this.cacheFile = path.join(__dirname, '../data/cache.json');
        this.cache = this.loadCache();
    }

    loadCache(): Record<string, { data: any; timestamp: number }> {
        try {
            if (fs.existsSync(this.cacheFile)) {
                return JSON.parse(fs.readFileSync(this.cacheFile, 'utf8'));
            }
        } catch (error: any) {
            console.log('Cache load error:', error.message);
        }
        return {};
    }

    async saveCache(): Promise<void> {
        try {
            await fs.writeJson(this.cacheFile, this.cache, { spaces: 2 });
        } catch (error: any) {
            console.log('Cache save error:', error.message);
        }
    }

    get(key: string, duration: number = CONFIG.CACHE_DURATION): any {
        const item = this.cache[key];
        if (item && Date.now() - item.timestamp < duration) {
            return item.data;
        }
        return null;
    }

    set(key: string, data: any): void {
        this.cache[key] = { data, timestamp: Date.now() };
    }
}

async function retryRequest<T>(fn: () => Promise<T>, attempts: number = CONFIG.RETRY_ATTEMPTS): Promise<T> {
    for (let i = 0; i < attempts; i++) {
        try {
            return await fn();
        } catch (error) {
            if (i === attempts - 1) throw error;
            await new Promise(resolve => setTimeout(resolve, CONFIG.RETRY_DELAY * Math.pow(2, i)));
        }
    }
    throw new Error('Retry failed');
}

class RateLimiter {
    private delay: number;
    private lastRequest: number = 0;

    constructor(delay: number) {
        this.delay = delay;
    }

    async wait(): Promise<void> {
        const jitter = Math.floor(Math.random() * CONFIG.JITTER_RANGE);
        const totalDelay = this.delay + jitter;
        
        const now = Date.now();
        const timeSinceLastRequest = now - this.lastRequest;
        if (timeSinceLastRequest < totalDelay) {
            await new Promise(resolve => setTimeout(resolve, totalDelay - timeSinceLastRequest));
        }
        this.lastRequest = Date.now();
    }
}

const leetcodeLimiter = new RateLimiter(CONFIG.RATE_LIMITS.LEETCODE);
const githubPRLimiter = new RateLimiter(CONFIG.RATE_LIMITS.GITHUB_PR);
const codeforcesLimiter = new RateLimiter(CONFIG.RATE_LIMITS.CODEFORCES);
const atcoderLimiter = new RateLimiter(CONFIG.RATE_LIMITS.ATCODER);
const skillrackLimiter = new RateLimiter(CONFIG.RATE_LIMITS.SKILLRACK);
const codechefLimiter = new RateLimiter(CONFIG.RATE_LIMITS.CODECHEF);
const cache = new Cache();
const tokenManager = new TokenManager();

const Adapters = {
    leetcode: async (username: string): Promise<LeetCodeData> => {
        if (!username) return { total: 0, easy: 0, medium: 0, hard: 0 };
        
        const cacheKey = `leetcode_${username}`;
        const cached = cache.get(cacheKey);
        if (cached) {
            console.log(`✅ LeetCode [${username}]: ${cached.total} (cached)`);
            return cached;
        }

        await leetcodeLimiter.wait();
        
        return retryRequest(async () => {
            const query = `
                query userProblemsSolved($username: String!) {
                    matchedUser(username: $username) {
                        submitStatsGlobal {
                            acSubmissionNum {
                                difficulty
                                count
                            }
                        }
                    }
                }
            `;

            const response = await axios.post('https://leetcode.com/graphql', {
                query,
                variables: { username }
            }, {
                timeout: CONFIG.REQUEST_TIMEOUT,
                headers: {
                    'Content-Type': 'application/json',
                    'User-Agent': 'Mozilla/5.0'
                }
            });

            const data = response.data?.data?.matchedUser?.submitStatsGlobal?.acSubmissionNum;
            if (!data) {
                console.log(`⚠️  LeetCode [${username}]: No data found`);
                return { total: 0, easy: 0, medium: 0, hard: 0 };
            }

            const result = {
                total: data.find((item: any) => item.difficulty === 'All')?.count || 0,
                easy: data.find((item: any) => item.difficulty === 'Easy')?.count || 0,
                medium: data.find((item: any) => item.difficulty === 'Medium')?.count || 0,
                hard: data.find((item: any) => item.difficulty === 'Hard')?.count || 0
            };

            console.log(`✅ LeetCode [${username}]: ${result.total} problems`);
            cache.set(cacheKey, result);
            return result;
        }).catch(error => {
            console.log(`❌ LeetCode [${username}]: ${error.message}`);
            return { total: 0, easy: 0, medium: 0, hard: 0 };
        });
    },

    githubPR: async (username: string): Promise<GitHubData> => {
        if (!username) return { mergedPRs: 0 };
        
        const cacheKey = `github_pr_${username}`;
        const cached = cache.get(cacheKey, CONFIG.GITHUB_PR_CACHE_DURATION);
        if (cached) {
            console.log(`✅ GitHub PR [${username}]: ${cached.mergedPRs} (cached)`);
            return cached;
        }

        await githubPRLimiter.wait();
        
        return retryRequest(async () => {
            const headers: any = {
                'Accept': 'application/vnd.github.v3+json',
                'User-Agent': 'Mozilla/5.0'
            };

            const token = tokenManager.getNextToken();
            if (token) {
                headers['Authorization'] = `Bearer ${token}`;
            }

            try {
                const prResponse = await axios.get(`https://api.github.com/search/issues`, {
                    params: {
                        q: `author:${username} type:pr is:merged`,
                        per_page: 1
                    },
                    headers,
                    timeout: CONFIG.REQUEST_TIMEOUT
                });

                const result = { mergedPRs: prResponse.data.total_count || 0 };
                console.log(`✅ GitHub PR [${username}]: ${result.mergedPRs} PRs`);
                cache.set(cacheKey, result);
                return result;
            } catch (error: any) {
                if (error.response?.status === 404) {
                    console.log(`⚠️  GitHub PR [${username}]: User not found`);
                    return { mergedPRs: 0 };
                }
                throw error;
            }
        }).catch(error => {
            console.log(`❌ GitHub PR [${username}]: ${error.message}`);
            return { mergedPRs: 0 };
        });
    },

    codeforces: async (username: string): Promise<CodeforcesData> => {
        if (!username) return { solved: 0 };
        
        const cacheKey = `codeforces_${username}`;
        const cached = cache.get(cacheKey);
        if (cached) {
            console.log(`✅ Codeforces [${username}]: ${cached.solved} (cached)`);
            return cached;
        }

        await codeforcesLimiter.wait();
        
        return retryRequest(async () => {
            const response = await axios.get(`https://codeforces.com/api/user.status`, {
                params: { handle: username },
                timeout: CONFIG.REQUEST_TIMEOUT,
                headers: { 'User-Agent': 'Mozilla/5.0' }
            });

            if (response.data.status !== 'OK') {
                console.log(`⚠️  Codeforces [${username}]: No data`);
                return { solved: 0 };
            }

            const solvedProblems = new Set<string>();
            response.data.result.forEach((submission: any) => {
                if (submission.verdict === 'OK') {
                    solvedProblems.add(`${submission.problem.contestId}-${submission.problem.index}`);
                }
            });

            const result = { solved: solvedProblems.size };
            console.log(`✅ Codeforces [${username}]: ${result.solved} problems`);
            cache.set(cacheKey, result);
            return result;
        }).catch(error => {
            console.log(`❌ Codeforces [${username}]: ${error.message}`);
            return { solved: 0 };
        });
    },

    atcoder: async (username: string): Promise<AtCoderData> => {
        if (!username) return { solved: 0 };
        
        const cacheKey = `atcoder_${username}`;
        const cached = cache.get(cacheKey);
        if (cached) {
            console.log(`✅ AtCoder [${username}]: ${cached.solved} (cached)`);
            return cached;
        }

        await atcoderLimiter.wait();
        
        return retryRequest(async () => {
            const response = await axios.get(`https://kenkoooo.com/atcoder/atcoder-api/v3/user/ac_rank`, {
                params: { user: username },
                timeout: CONFIG.REQUEST_TIMEOUT,
                headers: { 'User-Agent': 'Mozilla/5.0' }
            });

            const result = { solved: response.data?.count || 0 };
            console.log(`✅ AtCoder [${username}]: ${result.solved} problems`);
            cache.set(cacheKey, result);
            return result;
        }).catch(error => {
            console.log(`❌ AtCoder [${username}]: ${error.message}`);
            return { solved: 0 };
        });
    },

    skillrack: async (skillrackData: any): Promise<SkillrackData> => {
        if (!skillrackData) return { solved: 0, userInfo: null };
        if (typeof skillrackData === 'string') return { solved: 0, userInfo: null };
        if (!skillrackData.id || !skillrackData.key) return { solved: 0, userInfo: null };
        
        return await scrapeSkillRack(skillrackData, skillrackLimiter);
    },

    codechef: async (username: string): Promise<CodeChefData> => {
        if (!username) return { solved: 0, rating: 0, stars: 0, contests: 0 };
        
        const cacheKey = `codechef_${username}`;
        const cached = cache.get(cacheKey);
        if (cached) return cached;

        const result = await scrapeCodeChef(username, codechefLimiter);
        cache.set(cacheKey, result);
        return result;
    }
};

async function processStudent(student: Student): Promise<StudentResult> {
    const startTime = Date.now();
    
    try {
        const [leetcodeData, githubPRData, codeforcesData, atcoderData, skillrackData, codechefData] = await Promise.allSettled([
            Adapters.leetcode(student.handles?.leetcode),
            Adapters.githubPR(student.handles?.github),
            Adapters.codeforces(student.handles?.codeforces),
            Adapters.atcoder(student.handles?.atcoder),
            Adapters.skillrack(student.handles?.skillrack),
            Adapters.codechef(student.handles?.codechef)
        ]);

        const result: StudentResult = {
            id: student.id,
            name: student.name,
            handles: student.handles,
            data: {
                leetcode: leetcodeData.status === 'fulfilled' ? leetcodeData.value : { total: 0, easy: 0, medium: 0, hard: 0 },
                github: githubPRData.status === 'fulfilled' ? githubPRData.value : { mergedPRs: 0 },
                codeforces: codeforcesData.status === 'fulfilled' ? codeforcesData.value : { solved: 0 },
                atcoder: atcoderData.status === 'fulfilled' ? atcoderData.value : { solved: 0 },
                skillrack: skillrackData.status === 'fulfilled' ? skillrackData.value : { solved: 0, userInfo: null },
                codechef: codechefData.status === 'fulfilled' ? codechefData.value : { solved: 0, rating: 0, stars: 0, contests: 0 },
                totalCP: 0
            },
            processingTime: Date.now() - startTime,
            timestamp: new Date().toISOString()
        };

        result.data.totalCP = result.data.leetcode.total + result.data.codeforces.solved + 
                              result.data.atcoder.solved + (result.data.skillrack.solved || 0) + 
                              (result.data.codechef.solved || 0);

        return result;
    } catch (error: any) {
        console.error(`Error processing ${student.name}:`, error.message);
        return {
            id: student.id,
            name: student.name,
            handles: student.handles,
            data: {
                leetcode: { total: 0, easy: 0, medium: 0, hard: 0 },
                github: { mergedPRs: 0 },
                codeforces: { solved: 0 },
                atcoder: { solved: 0 },
                skillrack: { solved: 0, userInfo: null },
                codechef: { solved: 0, rating: 0, stars: 0, contests: 0 },
                totalCP: 0
            },
            processingTime: Date.now() - startTime,
            timestamp: new Date().toISOString()
        };
    }
}

async function processBatch(students: Student[], batchNumber: number, totalProcessed: number = 0): Promise<StudentResult[]> {
    console.log(`📦 Batch ${batchNumber}: Processing ${students.length} students...`);
    
    const results: StudentResult[] = [];
    
    for (let i = 0; i < students.length; i += CONFIG.CONCURRENCY) {
        const chunk = students.slice(i, i + CONFIG.CONCURRENCY);
        const chunkResults = await Promise.all(chunk.map(student => processStudent(student)));
        results.push(...chunkResults);
        
        const currentTotal = totalProcessed + i + chunkResults.length;
        console.log(`   ✓ ${Math.min(i + CONFIG.CONCURRENCY, students.length)}/${students.length}`);
        
        if (currentTotal > 0 && currentTotal % CONFIG.SESSION_BREAKS.EVERY_N_USERS === 0) {
            console.log(`\n   ⏸️  Session break (${currentTotal} users processed)`);
            console.log(`   💤 Waiting ${CONFIG.SESSION_BREAKS.BREAK_DURATION / 1000}s to prevent detection...\n`);
            await new Promise(resolve => setTimeout(resolve, CONFIG.SESSION_BREAKS.BREAK_DURATION));
        }
        
        if (i + CONFIG.CONCURRENCY < students.length) {
            await new Promise(resolve => setTimeout(resolve, CONFIG.BATCH_INTERVALS.BETWEEN_CHUNKS));
        }
    }
    
    return results;
}

async function runScraper(startId: number | null = null, endId: number | null = null): Promise<void> {
    const startTime = Date.now();
    console.log('🚀 Starting scraper for 20K users...');
    console.log(`📊 Config: Batch=${CONFIG.BATCH_SIZE}, Concurrency=${CONFIG.CONCURRENCY}, Jitter=${CONFIG.JITTER_RANGE}ms`);
    
    try {
        let students: Student[] = await fs.readJson(path.join(__dirname, '../data/students_mock.json'));
        
        if (startId && endId) {
            students = students.filter(s => s.id >= startId && s.id <= endId);
            console.log(`🎯 Range: Students ${startId} to ${endId} (${students.length} students)`);
        } else {
            console.log(`📋 Loaded ${students.length} students`);
        }
        
        const allResults: StudentResult[] = [];
        const totalBatches = Math.ceil(students.length / CONFIG.BATCH_SIZE);
        let totalProcessed = (startId || 1) - 1;
        
        for (let i = 0; i < students.length; i += CONFIG.BATCH_SIZE) {
            const batch = students.slice(i, i + CONFIG.BATCH_SIZE);
            const batchNumber = Math.floor(i / CONFIG.BATCH_SIZE) + 1;
            
            const batchResults = await processBatch(batch, batchNumber, totalProcessed);
            allResults.push(...batchResults);
            totalProcessed += batchResults.length;
            
            await fs.writeJson(path.join(__dirname, '../data/results.json'), allResults, { spaces: 2 });
            
            const avgTime = batchResults.reduce((sum, r) => sum + r.processingTime, 0) / batchResults.length;
            console.log(`✅ Batch ${batchNumber}/${totalBatches} completed. Avg: ${avgTime.toFixed(0)}ms\n`);
            
            if (i + CONFIG.BATCH_SIZE < students.length) {
                await new Promise(resolve => setTimeout(resolve, CONFIG.BATCH_INTERVALS.BETWEEN_BATCHES));
            }
        }
        
        await cache.saveCache();
        
        const totalTime = Date.now() - startTime;
        console.log(`\n🎉 Completed! Total: ${(totalTime / 1000).toFixed(2)}s`);
        console.log(`⚡ Avg per student: ${(totalTime / students.length).toFixed(0)}ms`);
        
    } catch (error: any) {
        console.error('❌ Scraping failed:', error.message);
        await cache.saveCache();
        throw error;
    }
}

const args = process.argv.slice(2);
const rangeArg = args.find(arg => arg.startsWith('--range='));

if (rangeArg) {
    const range = rangeArg.split('=')[1];
    const [start, end] = range.split('-').map(Number);
    runScraper(start, end).catch(console.error);
} else {
    runScraper().catch(console.error);
}

export { runScraper, processStudent, Adapters };
