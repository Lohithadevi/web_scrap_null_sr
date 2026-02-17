import axios from 'axios';

export async function scrapeSkillRack(skillrackData: any, rateLimiter: any) {
    if (!skillrackData) return { solved: 0, userInfo: null };
    
    let username: string, id: string, key: string | null;
    if (typeof skillrackData === 'string') {
        username = id = skillrackData;
        key = null;
    } else {
        username = skillrackData.username;
        id = skillrackData.id;
        key = skillrackData.key;
    }
    
    if (!username) return { solved: 0, userInfo: null };
    
    await rateLimiter.wait();
    
    try {
        const profileUrl = (id && key) 
            ? `https://www.skillrack.com/faces/resume.xhtml?id=${id}&key=${key}`
            : `https://www.skillrack.com/faces/resume.xhtml?id=${username}`;
        
        const response = await axios.get(profileUrl, {
            timeout: 15000,
            headers: { 'User-Agent': 'Mozilla/5.0' }
        });
        
        const html = response.data;
        
        if (!html || html.length < 1000) return { solved: 0, userInfo: null };
        
        let userInfo = null;
        const nameMatch = html.match(/<h[12][^>]*>([^<]+)<\/h[12]>/i);
        if (nameMatch && nameMatch[1] && !nameMatch[1].includes('SkillRack')) {
            userInfo = { name: nameMatch[1].trim(), profileFound: true };
        }
        
        let solved = 0;
        const patterns = [
            /<div class="statistic">\s*<div class="value">\s*<i[^>]*><\/i>(\d+)\s*<\/div>\s*<div class="label">\s*PROGRAMS SOLVED\s*<\/div>/i,
            /PROGRAMS SOLVED[\s\S]*?<\/i>(\d+)/i,
            /Programs?\s*Solved[:\s]*([0-9,]+)/i
        ];
        
        for (const pattern of patterns) {
            const match = html.match(pattern);
            if (match && match[1]) {
                const num = parseInt(match[1].replace(/,/g, ''));
                if (num > 0 && num < 3000) {
                    solved = num;
                    break;
                }
            }
        }
        
        return { solved, userInfo: userInfo || { name: username, profileFound: false } };
    } catch {
        return { solved: 0, userInfo: null };
    }
}
