export const GRSAI_API_URL = 'https://api.grsai.ai/v1' // Assuming based on docs URL but will verify if docs say otherwise.
// The docs link was https://grsai.com/dashboard/documents/sora-2
// And it said endpoints are /v1/video/sora-video etc.
// The domain is likely https://api.grsai.ai or similar. 
// However, the docs page content showed: grsai.com -> grsai.ai.
// Let's assume the base URL is https://api.grsai.ai for now or just proxy? 
// Actually, usually it's `https://api.grsai.ai` or similar. I'll make it configurable.

const API_BASE_URL = import.meta.env.VITE_GRSAI_API_URL || 'https://api.grsai.ai'

export const videoService = {
    async generateVideo(prompt, options = {}) {
        const apiKey = import.meta.env.VITE_GRSAI_API_KEY
        if (!apiKey) throw new Error('Missing Grsai API Key')

        // /v1/video/sora-video
        const response = await fetch(`${API_BASE_URL}/v1/video/sora-video`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                prompt,
                model: "sora-2",
                webHook: "-1", // Critical: Get ID immediate for polling
                aspectRatio: "16:9",
                ...options
            })
        })

        if (!response.ok) {
            const error = await response.json()
            throw new Error(error.message || 'Failed to generate video')
        }

        return response.json()
    },

    async getResult(taskId) {
        const apiKey = import.meta.env.VITE_GRSAI_API_KEY
        // /v1/draw/result - Docs say POST
        const response = await fetch(`${API_BASE_URL}/v1/draw/result`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${apiKey}`
            },
            body: JSON.stringify({
                id: taskId
            })
        })
        if (!response.ok) {
            const error = await response.json()
            throw new Error(error.message || 'Failed to get result')
        }
        return response.json()
    }
}
