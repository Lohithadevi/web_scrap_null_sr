# 🤖 Automation Schedule

## 📅 **WEEKDAY AUTOMATION** (Monday - Saturday)
**File:** `weekday-scraper.yml`  
**Schedule:** 1 AM UTC (Mon-Sat)

### What Runs:
✅ LeetCode  
✅ Codeforces  
✅ AtCoder  
✅ SkillRack  
✅ CodeChef  
❌ GitHub PR (uses cached data from Sunday)

### Timeline:
```
1:00 AM  - Start scraping 1-10K users
3:30 AM  - Complete 1-10K (2.5 hours)
3:30 AM  - Commit results
3:30 AM  - 2-hour break (avoid IP conflicts)
5:30 AM  - Start scraping 10K-20K users
8:00 AM  - Complete 10K-20K (2.5 hours)
8:00 AM  - Commit final results
```

**Total Duration:** 7 hours (2.5hr + 2hr break + 2.5hr)

---

## 🔄 **SUNDAY AUTOMATION** (GitHub PR Only)
**File:** `sunday-github-pr.yml`  
**Schedule:** 1 AM UTC (Sunday only)

### What Runs:
✅ GitHub PR (fresh scrape with 3 tokens)  
✅ All other platforms (from cache)

### Timeline:
```
1:00 AM  - Clear GitHub PR cache
1:00 AM  - Start GitHub PR scraping 1-10K users
3:30 AM  - Complete 1-10K (2.5 hours)
3:30 AM  - Commit results
3:30 AM  - 2-hour break (avoid IP conflicts)
5:30 AM  - Start GitHub PR scraping 10K-20K users
8:00 AM  - Complete 10K-20K (2.5 hours)
8:00 AM  - Commit final results
```

**Total Duration:** 7 hours (2.5hr + 2hr break + 2.5hr)

---

## 📊 **SUMMARY**

| Day | Platforms | Fresh Data | Cached Data | Duration |
|-----|-----------|------------|-------------|----------|
| **Mon-Sat** | 5 platforms | LeetCode, CF, AC, SR, CC | GitHub PR | 7 hours |
| **Sunday** | 6 platforms | GitHub PR | LeetCode, CF, AC, SR, CC | 7 hours |

**Key Points:**
- ✅ 2-hour break between batches prevents IP blocking
- ✅ GitHub PR runs weekly (Sunday) - saves API limits
- ✅ Other platforms run daily - data changes frequently
- ✅ 3 GitHub tokens for load balancing
- ✅ All runs complete by 8 AM UTC

**Abbreviations:**
- CF = Codeforces
- AC = AtCoder
- SR = SkillRack
- CC = CodeChef
