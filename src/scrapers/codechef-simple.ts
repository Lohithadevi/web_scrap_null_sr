import axios from 'axios';
import * as cheerio from 'cheerio';

export async function scrapeCodeChef(username: string, rateLimiter: any) {
    if (!username) return { solved: 0, rating: 0, stars: 0, contests: 0 };
    
    await rateLimiter.wait();
    
    try {
        const url = `https://www.codechef.com/users/${username}`;
        const response = await axios.get(url, {
            timeout: 30000,
            headers: { 'User-Agent': 'Mozilla/5.0' }
        });

        if (response.status !== 200) return { solved: 0, rating: 0, stars: 0, contests: 0 };

        const $ = cheerio.load(response.data);
        
        let rating = 0;
        const ratingElem = $('.rating-number');
        if (ratingElem.length) {
            const ratingMatch = ratingElem.text().trim().match(/\d+/);
            if (ratingMatch) rating = parseInt(ratingMatch[0]);
        }

        let solved = 0;
        const problemSection = $('section.rating-data-section.problems-solved');
        if (problemSection.length) {
            problemSection.find('h5').each((i, elem) => {
                const nextP = $(elem).next('p');
                if (nextP.length) {
                    solved += nextP.find('span[style*="font-size: 12px"]').length;
                }
            });
        }

        return { solved, rating, stars: getStars(rating), contests: problemSection.find('h5').length };
    } catch {
        return { solved: 0, rating: 0, stars: 0, contests: 0 };
    }
}

function getStars(rating: number): number {
    if (rating >= 2500) return 7;
    if (rating >= 2200) return 6;
    if (rating >= 2000) return 5;
    if (rating >= 1800) return 4;
    if (rating >= 1600) return 3;
    if (rating >= 1400) return 2;
    return 1;
}
