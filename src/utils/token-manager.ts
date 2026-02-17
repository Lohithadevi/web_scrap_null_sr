class TokenManager {
    private tokens: string[];
    private currentIndex: number = 0;

    constructor() {
        this.tokens = [
            process.env.GITHUB_TOKEN,
            process.env.GITHUB_TOKEN_2,
            process.env.GITHUB_TOKEN_3
        ].filter((t): t is string => !!t);

        if (this.tokens.length === 0) {
            console.log('⚠️  No GitHub tokens found in .env');
        } else {
            console.log(`✅ Loaded ${this.tokens.length} GitHub tokens`);
        }
    }

    getNextToken(): string | null {
        if (this.tokens.length === 0) return null;
        const token = this.tokens[this.currentIndex];
        this.currentIndex = (this.currentIndex + 1) % this.tokens.length;
        return token;
    }

    getTokenCount(): number {
        return this.tokens.length;
    }
}


export default TokenManager;
